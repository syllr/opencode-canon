// Per-project scaffold state in OpenCode plugin storage: key `project/<rootPath>`,
// value `{ enabled: boolean, mode: 'none' | 'lean' | 'grill' }`.

import { normalizeMode } from './mode.js';

export const DEFAULT_STATE = Object.freeze({ enabled: false, mode: 'none' });

export function stateKey(root) {
  return `project/${String(root || '')}`;
}

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_STATE };
  return {
    enabled: raw.enabled === true,
    mode: normalizeMode(raw.mode) || 'none',
  };
}

export async function readState(ctx, root) {
  const storage = ctx?.storage;
  if (!storage || typeof storage.get !== 'function') return { ...DEFAULT_STATE };
  try {
    return normalizeState(await storage.get(stateKey(root)));
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export async function writeState(ctx, root, state) {
  const storage = ctx?.storage;
  if (!storage || typeof storage.set !== 'function') {
    throw new Error('OpenCode Store 不可用，无法保存项目状态');
  }
  const next = normalizeState(state);
  await storage.set(stateKey(root), next);
  return next;
}
