// Persistent /scaffold mode (adapted from DietrichGebert/ponytail, MIT).
// State flag: $XDG_CONFIG_HOME/opencode/.scaffold-mode (fallback ~/.config/opencode/.scaffold-mode)
// Default mode: SCAFFOLD_DEFAULT_MODE -> ~/.config/opencode-scaffold/config.json defaultMode -> full

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_MODE = 'full';
export const RUNTIME_MODES = ['off', 'lite', 'full', 'grill'];
const MAX_MODE_BYTES = 64;

export function normalizeMode(mode) {
  if (typeof mode !== 'string') return null;
  const normalized = mode.trim().toLowerCase();
  if (normalized === 'ultra') return 'grill';
  return RUNTIME_MODES.includes(normalized) ? normalized : null;
}

function configRoot() {
  if (process.env.XDG_CONFIG_HOME) return process.env.XDG_CONFIG_HOME;
  if (process.platform === 'win32') {
    return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  }
  return path.join(os.homedir(), '.config');
}

export function statePath() {
  return path.join(configRoot(), 'opencode', '.scaffold-mode');
}

export function configPath() {
  return path.join(configRoot(), 'opencode-scaffold', 'config.json');
}

export function readModeFlag(file) {
  try {
    const entry = fs.lstatSync(file);
    if (!entry.isFile() || entry.size > MAX_MODE_BYTES) return null;
    const text = fs.readFileSync(file, 'utf8');
    if (Buffer.byteLength(text, 'utf8') > MAX_MODE_BYTES) return null;
    return normalizeMode(text);
  } catch {
    return null;
  }
}

export function writeModeFlag(file, mode) {
  const normalized = normalizeMode(mode);
  if (!normalized) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${Math.random().toString(16).slice(2)}.tmp`;
  let fd;
  try {
    fd = fs.openSync(temp, 'wx', 0o600);
    fs.writeFileSync(fd, normalized);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temp, file);
    return true;
  } catch (error) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // preserve original error
      }
    }
    try {
      fs.unlinkSync(temp);
    } catch {
      // preserve original error
    }
    throw error;
  }
}

export function getDefaultMode() {
  const envMode = normalizeMode(process.env.SCAFFOLD_DEFAULT_MODE);
  if (envMode) return envMode;
  try {
    const raw = fs.readFileSync(configPath(), 'utf8').replace(/^\uFEFF/, '');
    const config = JSON.parse(raw);
    const mode = normalizeMode(config?.defaultMode);
    if (mode) return mode;
  } catch {
    // missing or invalid config falls through
  }
  return DEFAULT_MODE;
}

export function writeDefaultMode(mode) {
  const normalized = normalizeMode(mode);
  if (!normalized) return null;
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let config = {};
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('config.json must be a JSON object');
    }
    config = parsed;
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  config.defaultMode = normalized;
  const temp = `${file}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(config, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temp, file);
  } catch (error) {
    try {
      fs.unlinkSync(temp);
    } catch {
      // preserve write error
    }
    throw error;
  }
  return normalized;
}

export function currentMode() {
  return readModeFlag(statePath()) || getDefaultMode();
}

/**
 * Persist a `/scaffold` command argument.
 * Returns { kind: 'mode' | 'default' | 'report' | 'invalid', mode?, message? }.
 */
export function persistMode(args) {
  const wanted = String(args == null ? '' : args).trim();
  const parts = wanted.toLowerCase().split(/\s+/).filter(Boolean);
  const [first, second] = parts;

  if (first === 'default') {
    const saved = writeDefaultMode(second);
    if (!saved) {
      return {
        kind: 'invalid',
        message: '用法：/scaffold default lite|full|grill|off',
      };
    }
    return { kind: 'default', mode: saved, message: `scaffold default ${saved}` };
  }

  const current = currentMode();
  if (!wanted) {
    if (current !== 'off') return { kind: 'report', mode: current, message: `scaffold ${current}` };
    const fallback = getDefaultMode() === 'off' ? 'full' : getDefaultMode();
    writeModeFlag(statePath(), fallback);
    return { kind: 'mode', mode: fallback, message: `scaffold ${fallback}` };
  }

  const mode = normalizeMode(wanted);
  if (!mode) {
    return { kind: 'invalid', message: '用法：/scaffold lite|full|grill|off 或 /scaffold default <level>' };
  }
  writeModeFlag(statePath(), mode);
  return { kind: 'mode', mode, message: `scaffold ${mode}` };
}
