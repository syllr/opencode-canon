// opencode-scaffold — project engineering scaffold plugin (OpenCode V2).
//
// Deterministic docs checks on write/edit, /docs-check command, bundled skills, and
// per-project enable/disable (`.opencode/scaffold.json`).

import { existsSync, readFileSync, readdirSync, watchFile, unwatchFile } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFile, checkProject, formatFindings, loadConfig } from './check/index.js';
import { currentMode, persistMode } from './mode.js';
import { getScaffoldInstructions } from './instructions.js';
import { projectConfigPath, projectStatus, isProjectEnabled, setProjectEnabled } from './project.js';
import { ensureCodeGraphWorkspace } from './codegraph.js';

const SKILLS_DIR = new URL('../skills/', import.meta.url);
const SKILL_FILE = 'SKILL.md';
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n)?/;

function parseSkill(id) {
  const file = fileURLToPath(new URL(`${id}/${SKILL_FILE}`, SKILLS_DIR));
  if (!existsSync(file)) return undefined;
  const text = readFileSync(file, 'utf8');
  const match = FRONTMATTER.exec(text);
  if (!match) return undefined;
  const fields = {};
  for (const raw of match[1].split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const entry = /^([A-Za-z0-9_/-]+):[ \t]*(.*)$/.exec(line);
    if (!entry) continue;
    fields[entry[1]] = entry[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  if (!fields.description) return undefined;
  const info = {
    id,
    name: fields.name || id,
    description: fields.description,
    path: file,
    content: text.replace(FRONTMATTER, '').replace(/^\s+/, '').trimEnd(),
  };
  if (fields['disable-model-invocation'] === 'true' || fields.autoinvoke === 'false') info.autoinvoke = false;
  return info;
}

function readSkills() {
  try {
    return readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
      .map(parseSkill)
      .filter(Boolean);
  } catch {
    return [];
  }
}

function relativePath(root, inputPath) {
  if (typeof inputPath !== 'string' || inputPath === '') return undefined;
  const abs = path.isAbsolute(inputPath) ? inputPath : path.resolve(root, inputPath);
  const rel = path.relative(root, abs).replaceAll('\\', '/');
  if (!rel || rel.startsWith('..')) return undefined;
  return rel;
}

async function sendReport(ctx, input, text) {
  if (typeof ctx.session?.synthetic === 'function') {
    try {
      await ctx.session.synthetic({
        sessionID: input.sessionID,
        text,
        description: text,
        metadata: { displayText: text },
        resume: false,
      });
      return;
    } catch {
      // fall through
    }
  }
  if (typeof ctx.session?.prompt === 'function') {
    try {
      await ctx.session.prompt({
        ...input.prompt,
        sessionID: input.sessionID,
        text,
        metadata: { displayText: text },
        delivery: input.delivery,
      });
    } catch {
      // feedback is best effort
    }
  }
}

export default {
  id: 'opencode-scaffold',

  async setup(ctx) {
    const root = ctx.location?.directory;
    if (typeof root !== 'string' || root === '') return;

    const disposers = [];
    const keep = (registration) => {
      if (registration && typeof registration.dispose === 'function') disposers.push(registration);
      return registration;
    };

    const featureDisposers = [];
    let featuresOn = false;
    let disposed = false;
    let syncTask = null;
    let syncAgain = false;
    let codegraphStarted = false;

    async function disposeFeatureRegistrations() {
      const list = featureDisposers.splice(0).reverse();
      for (const registration of list) {
        try {
          await registration.dispose();
        } catch {
          // best effort
        }
      }
    }

    async function enableFeatures() {
      if (featuresOn) return;
      featuresOn = true;
      try {
        const skills = readSkills();
        if (skills.length > 0 && typeof ctx.skill?.transform === 'function') {
          const registration = await ctx.skill.transform((editor) => {
            for (const skill of skills) editor.add(skill);
          });
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.command?.transform === 'function') {
          const registration = await ctx.command.transform((editor) => {
            editor.add({
              name: 'docs-check',
              description: '机械检查 docs 链接、锚点、路径引用与 ownership（不调用模型）',
              execute: async (input) => {
                if (!isProjectEnabled(root)) {
                  await sendReport(ctx, input, 'docs-check: 本项目未启用工程脚手架');
                  return;
                }
                const config = loadConfig(root);
                const raw = String(input?.prompt?.text || '').trim();
                if (raw) {
                  const rel = relativePath(root, raw);
                  if (!rel) {
                    await sendReport(ctx, input, `docs-check: 路径在工作区外或无效：${raw}`);
                    return;
                  }
                  await sendReport(ctx, input, formatFindings(checkFile(root, rel, config)));
                  return;
                }
                await sendReport(ctx, input, formatFindings(checkProject(root, config)));
              },
            });
          });
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
      } catch (error) {
        featuresOn = false;
        await disposeFeatureRegistrations();
        throw error;
      }
    }

    function startCodeGraph() {
      if (codegraphStarted) return;
      codegraphStarted = true;
      void ensureCodeGraphWorkspace(root)
        .catch(() => {
          codegraphStarted = false;
        });
    }

    async function syncFeatures() {
      if (isProjectEnabled(root)) {
        await enableFeatures();
        startCodeGraph();
      } else if (featuresOn) {
        await disposeFeatureRegistrations();
        featuresOn = false;
      }
    }

    function requestSync() {
      if (disposed) return Promise.resolve();
      if (syncTask) {
        syncAgain = true;
        return syncTask;
      }
      syncTask = (async () => {
        try {
          do {
            syncAgain = false;
            await syncFeatures();
          } while (syncAgain && !disposed);
        } catch {
          // transient registration error: next state change retries
        } finally {
          syncTask = null;
          if (syncAgain && !disposed) requestSync();
        }
      })();
      return syncTask;
    }

    // Project switch / rules mode command: always registered.
    if (typeof ctx.command?.transform === 'function') {
      keep(
        await ctx.command.transform((editor) => {
          editor.add({
            name: 'scaffold',
            description: '切换规则档位（lite/full/grill）或关闭本项目（off）；/scaffold default <level> 保存默认档位',
            execute: async (input) => {
              const raw = String(input?.prompt?.text || '').trim();
              const parts = raw.toLowerCase().split(/\s+/).filter(Boolean);
              let message;
              try {
                if (parts.length === 1 && parts[0] === 'off') {
                  setProjectEnabled(root, false);
                  message = 'scaffold off（本项目已关闭工程脚手架）';
                } else if (parts.length === 1 && ['lite', 'full', 'grill', 'ultra'].includes(parts[0])) {
                  setProjectEnabled(root, true);
                  message = persistMode(parts[0]).message;
                } else if (parts.length === 0) {
                  const status = projectStatus(root);
                  if (status === 'disabled') {
                    message = 'scaffold off（本项目未启用；/scaffold lite|full|grill 或在文档面板点「启用」）';
                  } else {
                    message = persistMode('').message;
                  }
                } else {
                  message = persistMode(raw).message;
                }
              } catch (error) {
                message = `scaffold: ${error?.message || String(error)}`;
              }
              await requestSync();
              await sendReport(ctx, input, message);
            },
          });
        }),
      );
    }

    await requestSync();

    const addRuleset = (event) => {
      if (!isProjectEnabled(root)) return;
      const mode = currentMode();
      if (mode === 'off') return;
      const text = getScaffoldInstructions(mode);
      if (!text || !Array.isArray(event.system)) return;
      event.system.push({ type: 'text', text });
    };
    if (typeof ctx.session?.hook === 'function') {
      try {
        keep(await ctx.session.hook('context', addRuleset));
        keep(await ctx.session.hook('compaction', addRuleset));
      } catch {
        // older hosts may not expose both session hooks
      }
    }

    const configFile = projectConfigPath(root);
    const onConfigChange = () => {
      requestSync();
    };
    watchFile(configFile, { persistent: false, interval: 800 }, onConfigChange);

    return async () => {
      disposed = true;
      unwatchFile(configFile, onConfigChange);
      if (syncTask) {
        try {
          await syncTask;
        } catch {
          // best effort
        }
      }
      await disposeFeatureRegistrations();
      featuresOn = false;
      for (const registration of disposers.reverse()) {
        try {
          await registration.dispose();
        } catch {
          // best effort
        }
      }
    };
  },
};
