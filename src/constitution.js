// Project constitution managed block in the project root AGENTS.md.
// Enabled projects get the generic clauses written/refreshed on enable/load.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONSTITUTION_TEMPLATE = fileURLToPath(new URL('../assets/constitution.md', import.meta.url));
export const BEGIN_MARKER = '<!-- opencode-canon:begin -->';
export const END_MARKER = '<!-- opencode-canon:end -->';

function block(text) {
  return `${BEGIN_MARKER}\n\n${text.trim()}\n\n${END_MARKER}`;
}

function replaceBlock(source, replacement) {
  const start = source.indexOf(BEGIN_MARKER);
  const stop = source.indexOf(END_MARKER, start + BEGIN_MARKER.length);
  if (start === -1 || stop === -1) return null;
  return source.slice(0, start) + replacement + source.slice(stop + END_MARKER.length);
}

function readIfExists(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function isSymlink(file) {
  try {
    return fs.lstatSync(file).isSymbolicLink();
  } catch {
    return false;
  }
}

export function ensureConstitution(root) {
  const template = readIfExists(CONSTITUTION_TEMPLATE);
  if (!template) return false;
  const file = path.join(root, 'AGENTS.md');
  if (isSymlink(file)) {
    console.warn(`[opencode-canon] 跳过写入 AGENTS.md：${file} 是符号链接`);
    return false;
  }
  const current = readIfExists(file);
  const managed = block(template);
  let next;
  if (current === null || current.trim() === '') {
    next = `${managed}\n`;
  } else {
    const replaced = replaceBlock(current, managed);
    next = replaced === null ? `${managed}\n\n${current.replace(/^\s*\n/, '')}` : replaced;
  }
  if (next === current) return false;
  const temp = `${file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    fs.writeFileSync(temp, next, 'utf8');
    fs.renameSync(temp, file);
  } catch (error) {
    try {
      fs.unlinkSync(temp);
    } catch {
      // preserve write error
    }
    throw error;
  }
  return true;
}
