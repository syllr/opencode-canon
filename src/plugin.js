// opencode-canon — project engineering scaffold plugin (OpenCode V2).
//
// Plugin-native docs tools, bundled skills, rules, and per-project state in
// OpenCode plugin storage (`project/<rootPath>`).

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { registerDocsTools } from './docs-tools.js';
import { registerPlanTools } from './plan-tools.js';
import { registerDebtTools } from './debt-tools.js';
import { registerAdrTools } from './adr-tools.js';
import { registerFlowTools } from './flow-tools.js';
import { registerDomainTools } from './domain-tools.js';
import { registerDataTools } from './data-tools.js';
import { registerGlossaryTools } from './glossary-tools.js';
import { registerContextTools } from './context-tools.js';
import { DEFAULT_MODE, MODE_LABELS, normalizeMode } from './mode.js';
import { detectCliTools, getScaffoldInstructions, isFullCodeModeTools } from './instructions.js';
import { normalizeState, readState, writeState } from './project.js';
import { ScaffoldRpc } from './rpc.js';
import { ensureConstitution } from './constitution.js';
import { appendPlanGuidance, removePlanGuidance } from './plan-guidance.js';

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
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const indent = raw.match(/^\s*/)[0].length;
    const entry = /^\s*([A-Za-z0-9_./-]+):[ \t]*(.*)$/.exec(raw);
    if (!entry) continue;
    const key = entry[1];
    const rest = entry[2].trim();
    if (key === 'metadata' && rest === '') continue;
    const indicator = /^([>|])([+-]?)$/.exec(rest);
    if (indicator) {
      const block = [];
      let j = i + 1;
      while (j < lines.length) {
        const next = lines[j];
        if (!next.trim()) {
          block.push('');
          j += 1;
          continue;
        }
        if (next.match(/^\s*/)[0].length <= indent) break;
        block.push(next.trim());
        j += 1;
      }
      const joined = indicator[1] === '>' ? block.join(' ') : block.join('\n');
      const chomp = indicator[2];
      const body = (chomp === '-' ? joined : chomp === '+' ? `${joined}\n` : joined).trim();
      fields[key] = body;
      i = j - 1;
      continue;
    }
    fields[key] = rest.replace(/^(['"])(.*)\1$/, '$2');
  }
  if (!fields.description) return undefined;
  const info = {
    id,
    name: fields.name || id,
    description: fields.description,
    path: file,
    content: text.replace(FRONTMATTER, '').replace(/^\s+/, '').trimEnd(),
  };
  const autoinvoke = fields['opencode/autoinvoke'] ?? fields['metadata.opencode/autoinvoke'];
  if (fields['disable-model-invocation'] === 'true' || autoinvoke === 'false' || fields.autoinvoke === 'false') {
    info.autoinvoke = false;
  }
  return info;
}

function readSkills() {
  try {
    return readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
      .map((id) => {
        try {
          return parseSkill(id);
        } catch {
          return undefined;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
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
  id: 'opencode-canon',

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
    let syncRetryTimer = null;
    let syncFailures = 0;
    let projectState = await readState(ctx, root);

    let stateWriteQueue = Promise.resolve();
    function updateProjectState(patch) {
      const apply = async () => {
        projectState = await writeState(ctx, root, normalizeState({ ...projectState, ...(patch || {}) }));
        await requestSync();
        return projectState;
      };
      stateWriteQueue = stateWriteQueue.then(apply, apply);
      return stateWriteQueue;
    }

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
        if (typeof ctx.agent?.transform === 'function') {
          let planAgent = null;
          const inner = await ctx.agent.transform((editor) => {
            editor.update('plan', (agent) => {
              planAgent = agent;
              appendPlanGuidance(agent);
            });
          });
          featureDisposers.push({
            dispose: async () => {
              try {
                if (planAgent) removePlanGuidance(planAgent);
              } finally {
                if (inner && typeof inner.dispose === 'function') await inner.dispose();
              }
            },
          });
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerDocsTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerPlanTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerDebtTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerAdrTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerFlowTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerDomainTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerDataTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerGlossaryTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
        if (typeof ctx.tool?.transform === 'function') {
          const registration = await registerContextTools(ctx, root);
          if (registration && typeof registration.dispose === 'function') featureDisposers.push(registration);
        }
      } catch (error) {
        featuresOn = false;
        await disposeFeatureRegistrations();
        throw error;
      }
    }

    async function syncFeatures() {
      if (projectState.enabled) {
        try {
          ensureConstitution(root);
        } catch {
          // constitution write must not block feature registration
        }
        await enableFeatures();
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
      if (syncRetryTimer) {
        clearTimeout(syncRetryTimer);
        syncRetryTimer = null;
      }
      syncTask = (async () => {
        try {
          do {
            syncAgain = false;
            await syncFeatures();
          } while (syncAgain && !disposed);
          syncFailures = 0;
        } catch (error) {
          syncFailures += 1;
          const message = error && error.message ? error.message : String(error);
          console.error(`[opencode-canon] 同步插件功能失败：${message}`);
          if (!disposed) {
            const delay = Math.min(30000, 1000 * 2 ** Math.min(5, syncFailures - 1));
            syncRetryTimer = setTimeout(() => {
              syncRetryTimer = null;
              if (!disposed) void requestSync();
            }, delay);
            if (typeof syncRetryTimer.unref === 'function') syncRetryTimer.unref();
          }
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
            name: 'canon',
            description: '开关工程脚手架并切换/查看规则强度（off 关闭项目；none/lean/grill 启用并设强度；无参数查看）',
            execute: async (input) => {
              const raw = String(input?.prompt?.text || '').trim();
              const parts = raw.toLowerCase().split(/\s+/).filter(Boolean);
              let message;
              try {
                if (parts.length === 1 && parts[0] === 'off') {
                  await updateProjectState({ enabled: false });
                  message = 'canon off（本项目已关闭工程脚手架）';
                } else if (parts.length === 0) {
                  if (!projectState.enabled) {
                    message = 'canon off（本项目未启用；/canon off|none|lean|grill，对应 关闭/无/精简/确认，或在项目视图面板点「启用」）';
                  } else {
                    message = `canon ${projectState.mode}（规则强度：${MODE_LABELS[projectState.mode] || MODE_LABELS[DEFAULT_MODE]}；/canon off|none|lean|grill，对应 关闭/无/精简/确认）`;
                  }
                } else {
                  const mode = normalizeMode(raw);
                  if (!mode) {
                    message = '用法：/canon off|none|lean|grill（off=关闭，none=无，lean=精简，grill=确认）';
                  } else {
                    await updateProjectState({ enabled: true, mode });
                    message = `canon ${mode}（规则强度：${MODE_LABELS[mode]}）`;
                  }
                }
              } catch (error) {
                message = `canon: ${error?.message || String(error)}`;
              }
              await requestSync();
              await sendReport(ctx, input, message);
            },
          });
        }),
      );
    }

    if (typeof ctx.rpc?.register === 'function') {
      try {
        keep(
          await ctx.rpc.register(ScaffoldRpc, {
            getState: async () => ({ enabled: projectState.enabled, mode: projectState.mode }),
            setEnabled: async (input, context) => {
              try {
                const next = await updateProjectState({ enabled: input?.enabled === true });
                return { enabled: next.enabled, mode: next.mode };
              } catch (error) {
                const message = error?.message || String(error);
                if (typeof context?.error === 'function') {
                  return context.error('storage_unavailable', message, {});
                }
                throw error;
              }
            },
            setMode: async (input, context) => {
              const mode = normalizeMode(input?.mode);
              if (!mode) {
                const message = '无效的规则强度：' + String(input?.mode);
                if (typeof context?.error === 'function') {
                  return context.error('invalid_mode', message, { mode: String(input?.mode ?? '') });
                }
                throw new Error(message);
              }
              try {
                const next = await updateProjectState({ mode });
                return { enabled: next.enabled, mode: next.mode };
              } catch (error) {
                const message = error?.message || String(error);
                if (typeof context?.error === 'function') {
                  return context.error('storage_unavailable', message, {});
                }
                throw error;
              }
            },
            notifyDocCleanup: async (input) => {
              const sessionID = typeof input?.sessionID === 'string' ? input.sessionID.trim() : '';
              if (!sessionID || typeof ctx.session?.synthetic !== 'function') return { sent: false };
              const deletedPaths = Array.isArray(input?.deletedPaths)
                ? input.deletedPaths
                    .filter((item) => typeof item === 'string' && item.trim())
                    .map((item) => item.trim())
                : [];
              if (!deletedPaths.length) return { sent: false };
              const directory = typeof input?.directory === 'string' && input.directory.trim() ? input.directory.trim() : root;
              const parentPath = typeof input?.parentPath === 'string' ? input.parentPath.trim() : '';
              const parentTitle = typeof input?.parentTitle === 'string' ? input.parentTitle.trim() : '';
              const lines = [
                '已删除文档：',
                ...deletedPaths.map((item) => `- ${item}`),
                `项目：${directory}`,
              ];
              if (parentPath) {
                lines.push('', `被删除的是子流程文档，父流程：${parentTitle ? `《${parentTitle}》（${parentPath}）` : parentPath}`);
              }
              lines.push(
                '',
                '请检查 docs/ 下所有文档（包括 docs/AGENTS.md、相关 L1/L2 文档与流程父子文档）中对已删除文档的引用残留，按项目文档规范清理或更新：',
                '- 修正或删除指向已删除文档的相对链接、路径文字、表格与导航引用；',
                '- 流程文档重点清理父流程中残留的「子流程：」链接、步骤说明与步骤编号，保持父流程其余步骤与编号连续；如父流程整步已无意义，先向用户确认；',
                '- 保持文档当前态，不保留「已废弃 / 已迁移」占位；',
                '- 不要修改无关内容；如果删除影响文档结构或拿不准如何调整，先向用户确认。',
              );
              const description = parentPath ? '已删除子流程文档，请清理父流程引用并巡检文档' : '已删除文档，请巡检文档引用';
              try {
                await ctx.session.synthetic({
                  sessionID,
                  text: lines.join('\n'),
                  description,
                  metadata: { displayText: description },
                  resume: true,
                });
                return { sent: true };
              } catch {
                return { sent: false };
              }
            },
          }),
        );
      } catch {
        // RPC unavailable in older hosts; CLI state still works
      }
    }

    await requestSync();

    const addRuleset = (event) => {
      if (!projectState.enabled || !Array.isArray(event.system)) return;
      const tools = event.tools && typeof event.tools === 'object' ? event.tools : {};
      const directOnly = !tools.execute;
      const text = getScaffoldInstructions(projectState.mode, detectCliTools(), {
        fullCodeMode: isFullCodeModeTools(tools),
        directOnly,
        ...(directOnly ? { hasShell: Boolean(tools.shell) } : {}),
      });
      if (!text) return;
      event.system.splice(1, 0, { type: 'text', text });
    };
    if (typeof ctx.session?.hook === 'function') {
      try {
        keep(await ctx.session.hook('context', addRuleset));
        keep(await ctx.session.hook('compaction', addRuleset));
      } catch {
        // older hosts may not expose both session hooks
      }
    }

    return async () => {
      disposed = true;
      if (syncRetryTimer) {
        clearTimeout(syncRetryTimer);
        syncRetryTimer = null;
      }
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
