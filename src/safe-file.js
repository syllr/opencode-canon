// Write files atomically while refusing paths that escape the allowed root or are symlinks.

import { chmodSync, existsSync, lstatSync, mkdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function isWithin(rootReal, targetReal) {
    const rel = path.relative(rootReal, targetReal);
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function assertWritableTargetInside(rootDir, targetPath) {
    const rootAbs = path.resolve(rootDir);
    if (!existsSync(rootAbs)) mkdirSync(rootAbs, { recursive: true });
    const rootReal = realpathSync(rootAbs);
    const targetAbs = path.resolve(targetPath);
    const parentAbs = path.dirname(targetAbs);
    let ancestor = parentAbs;
    while (!existsSync(ancestor)) {
        const next = path.dirname(ancestor);
        if (next === ancestor) break;
        ancestor = next;
    }
    const ancestorReal = realpathSync(ancestor);
    if (ancestorReal !== rootReal && !isWithin(rootReal, ancestorReal)) {
        throw new Error('目标路径越出允许目录：' + targetPath);
    }
    mkdirSync(parentAbs, { recursive: true });
    const parentReal = realpathSync(parentAbs);
    if (parentReal !== rootReal && !isWithin(rootReal, parentReal)) {
        throw new Error('目标路径越出允许目录：' + targetPath);
    }
    let existing = null;
    try {
        existing = lstatSync(targetAbs);
    } catch {
        existing = null;
    }
    if (existing && existing.isSymbolicLink()) {
        throw new Error('目标路径是符号链接，拒绝写入：' + targetPath);
    }
    if (existing && !existing.isFile()) {
        throw new Error('目标路径不是普通文件：' + targetPath);
    }
    if (existing) {
        const targetReal = realpathSync(targetAbs);
        if (!isWithin(rootReal, targetReal)) {
            throw new Error('目标路径越出允许目录：' + targetPath);
        }
    }
    return { rootReal, targetAbs, existing };
}

export function writeFileAtomicallyInside(rootDir, targetPath, content) {
    const { targetAbs, existing } = assertWritableTargetInside(rootDir, targetPath);
    const tmp = targetAbs + '.' + process.pid + '.' + Date.now() + '.' + Math.random().toString(16).slice(2) + '.tmp';
    try {
        writeFileSync(tmp, content, 'utf8');
        if (existing) chmodSync(tmp, existing.mode);
        renameSync(tmp, targetAbs);
    } catch (error) {
        try {
            unlinkSync(tmp);
        } catch {
            // best effort
        }
        throw error;
    }
}
