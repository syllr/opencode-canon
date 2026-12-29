// Per-project scaffold state stored in `.opencode/scaffold.json` (`enabled`).
// Binary: only `enabled: true` enables; missing file/field or any other value is disabled.

import fs from 'node:fs';
import path from 'node:path';

export const PROJECT_CONFIG = path.join('.opencode', 'scaffold.json');

export function projectConfigPath(root) {
  return path.join(root, PROJECT_CONFIG);
}

function readObject(file) {
  try {
    let raw = fs.readFileSync(file, 'utf8');
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function projectStatus(root) {
  const file = projectConfigPath(root);
  if (!fs.existsSync(file)) return 'disabled';
  const config = readObject(file);
  return config && config.enabled === true ? 'enabled' : 'disabled';
}

export function isProjectEnabled(root) {
  return projectStatus(root) === 'enabled';
}

export function setProjectEnabled(root, enabled) {
  const file = projectConfigPath(root);
  const config = readObject(file) || {};
  config.enabled = !!enabled;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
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
  return config;
}
