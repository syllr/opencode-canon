// Shared workspace file helpers for doc indexes and validated read/write tools.

import { existsSync, lstatSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { writeFileAtomicallyInside, assertWritableTargetInside } from './safe-file.js';

export function normalizeRel(rel) {
    return String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

export function hasInvalidSegments(rel) {
    const norm = normalizeRel(rel);
    if (!norm || norm.startsWith('/')) return true;
    return norm.split('/').some((segment) => segment === '.' || segment === '..');
}

export function walkMarkdown(root, dirRel, overrides) {
    const dir = path.join(root, dirRel);
    const found = new Set();
    if (existsSync(dir)) {
        const walk = (current, relDir) => {
            let entries;
            try {
                entries = readdirSync(current, { withFileTypes: true });
            } catch {
                return;
            }
            for (const entry of entries) {
                if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
                const rel = `${relDir}/${entry.name}`;
                if (entry.isDirectory()) {
                    walk(path.join(current, entry.name), rel);
                } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
                    found.add(rel);
                }
            }
        };
        walk(dir, dirRel);
    }
    if (overrides) {
        for (const [rel, content] of overrides) {
            const norm = normalizeRel(rel);
            if (content === null || !norm.toLowerCase().endsWith('.md')) {
                found.delete(norm);
                continue;
            }
            if (norm === dirRel || norm.startsWith(`${dirRel}/`)) found.add(norm);
        }
    }
    return Array.from(found).sort();
}

export function readDocText(root, rel, overrides) {
    const norm = normalizeRel(rel);
    if (overrides && overrides.has(norm)) {
        const value = overrides.get(norm);
        if (value === null || value === undefined) throw new Error('文件不存在：' + norm);
        return value;
    }
    return readFileSync(path.join(root, norm), 'utf8');
}

export function applyChanges(root, changes) {
    const rootAbs = path.resolve(root);
    const normalized = changes.map((change) => ({
        path: normalizeRel(change.path),
        content: change.content === null || change.content === undefined ? null : change.content,
    }));
    const writes = [];
    const deletes = [];
    for (const change of normalized) {
        if (!change.path || change.path.startsWith('/') || change.path.split('/').includes('..')) {
            throw new Error('文档路径不合法：' + change.path);
        }
        const target = path.resolve(rootAbs, change.path);
        if (!target.startsWith(rootAbs + path.sep)) {
            throw new Error('文档路径越出工作区：' + change.path);
        }
        if (change.content === null) {
            if (!existsSync(target)) continue;
            const st = lstatSync(target);
            if (st.isSymbolicLink() || !st.isFile()) throw new Error('拒绝删除非普通文件：' + change.path);
            assertWritableTargetInside(rootAbs, target);
            deletes.push(target);
        } else {
            assertWritableTargetInside(rootAbs, target);
            writes.push({ target, content: change.content });
        }
    }
    for (const item of writes) writeFileAtomicallyInside(rootAbs, item.target, item.content);
    for (const target of deletes) unlinkSync(target);
}
