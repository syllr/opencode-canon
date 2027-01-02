// Load gui/*.js fresh per plugin load; Node's CommonJS cache survives ESM hot reloads.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const guiDir = path.resolve(fileURLToPath(new URL('../gui/', import.meta.url)));
let cleared = false;

export function requireGui(name) {
    if (!cleared) {
        cleared = true;
        const prefix = guiDir + path.sep;
        for (const key of Object.keys(require.cache)) {
            if (key.startsWith(prefix)) delete require.cache[key];
        }
    }
    return require(path.join(guiDir, name));
}
