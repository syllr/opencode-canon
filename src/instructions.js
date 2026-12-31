// Builds the injected scaffold rules for the active rule strength from rules/craft.md.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_MODE, normalizeMode } from './mode.js';

const RULES_PATH = fileURLToPath(new URL('../rules/craft.md', import.meta.url));

const PLAIN_ROUTING_HINT = [
  '- 工具路由（plain Code Mode）：读文件用内置 `read`（offset/limit），不要用 shell `sed -n`/`cat`/`head` 读源码；搜索用内置 `grep`，枚举用内置 `glob`；编辑优先内置 `edit`/`write`（GPT 用 `patch`）；结构化解析/匹配、批量替换、文件枚举等外部 CLI 走 shell，`-l`/计数/管道/远程也走 shell。',
  '- 代码结构/调用链/影响范围用 `execute` 里的 `tools.codegraph.*`（见 `codegraph` skill；返回源码视为已读）；未在 catalog 的工具在 `execute` 里先 `search`。多步/批量/循环条件用 `execute` 编排 `tools.*`，单步直接调工具。',
  '- 控制输出：先 `-l`/计数再按行段读，禁止无上限 grep/cat；用 `--max-columns`、`-m`、`head`、`offset/limit` 限制结果。',
].join('\n');

const DIRECT_ROUTING_HINT = [
  '- 工具路由（直接工具）：只用当前可用的直接文件/搜索/编辑工具；不要调用当前工具列表中不存在的工具。',
  '- 控制输出：先 `-l`/计数再按行段读，禁止无上限 grep/cat；用 `--max-columns`、`-m`、`head`、`offset/limit` 限制结果。',
].join('\n');

const FULL_CODE_MODE_ROUTING_HINT = [
  '- 工具路由（full Code Mode）：`glob`/`grep` 被官方隐藏；内置文件工具在 `execute` 里用 `tools.read`/`tools.write`/`tools.edit`（GPT 用 `tools.patch`）/`tools.shell`，外部 CLI 也通过 `tools.shell` 调用。',
  '- 搜索/枚举走 `tools.shell`（优先下方 CLI；未提示用系统命令），不要调用 `grep`/`glob`；代码结构/调用链/影响范围用 `tools.codegraph.*`（见 `codegraph` skill；返回源码视为已读）；未在 catalog 的工具先 `search`；多步/批量/循环条件用 `execute` 编排 `tools.*`。',
  '- 控制输出：先 `-l`/计数再按行段读，禁止无上限 grep/cat；用 `--max-columns`、`-m`、`head`、`tools.read` offset/limit。',
].join('\n');

function executableNames(name, env) {
  if (process.platform !== 'win32') return [name];
  const exts = String(env.PATHEXT || '.COM;.EXE;.BAT;.CMD')
    .split(';')
    .map((ext) => ext.trim())
    .filter(Boolean);
  return exts.map((ext) => name + ext.toLowerCase());
}

function findExecutable(dirs, names, env) {
  for (const name of names) {
    const candidates = executableNames(name, env);
    for (const dir of dirs) {
      for (const candidate of candidates) {
        const file = path.join(dir, candidate);
        try {
          fs.accessSync(file, process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK);
          if (fs.statSync(file).isFile()) return name;
        } catch {
          // keep scanning PATH
        }
      }
    }
  }
  return null;
}

export function detectCliTools(env = process.env) {
  const dirs = String(env?.PATH || '').split(path.delimiter).filter(Boolean);
  return {
    astGrep: Boolean(findExecutable(dirs, ['ast-grep'], env)),
    yq: Boolean(findExecutable(dirs, ['yq'], env)),
    jq: Boolean(findExecutable(dirs, ['jq'], env)),
    rg: Boolean(findExecutable(dirs, ['rg'], env)),
    sd: Boolean(findExecutable(dirs, ['sd'], env)),
    fd: findExecutable(dirs, ['fd', 'fdfind'], env),
  };
}

export function renderCliHints(available, options = {}) {
  if (!available || options.hasShell === false) return '';
  const structured = [];
  if (available.astGrep) {
    const graph = options.directOnly ? '' : '（符号关系/调用链优先 `tools.codegraph.*`）';
    const capability = options.hasEdit === false ? '结构化匹配' : '结构化匹配/重写';
    structured.push(`${capability}用 \`ast-grep run -p 'pattern' -l <lang>\`${graph}`);
  }
  if (available.yq) structured.push('YAML/XML/TOML 等用 `yq`（必要时 `yq -o=json ... | jq`）');
  if (available.jq) structured.push('JSON 用 `jq`');
  const shell = [];
  if (available.rg)
    shell.push('`rg` 搜索（`-l`/`-c`/`--max-columns 240`，不用系统 `grep` 递归）');
  if (available.sd && options.hasEdit !== false)
    shell.push('`sd` 批量替换（仍优先内置编辑，不用 `sed -i`）');
  if (available.fd) shell.push(`\`${available.fd}\` 枚举（管道/深度/排除；不用 \`find\`）`);
  const lines = [];
  if (structured.length)
    lines.push(`- ${structured.join('；')}${available.yq || available.jq ? '；不写临时 Python' : ''}。`);
  if (shell.length) lines.push(`- shell：${shell.join('；')}。`);
  if (lines.length === 0) return '';
  return `\n${lines.join('\n')}`;
}

export function isFullCodeModeTools(tools) {
  if (!tools || typeof tools !== 'object') return false;
  return Boolean(tools.execute) && !tools.read && !tools.shell;
}

function routingBlock(available, options = {}) {
  const base = options.fullCodeMode
    ? FULL_CODE_MODE_ROUTING_HINT
    : options.directOnly
      ? DIRECT_ROUTING_HINT
      : PLAIN_ROUTING_HINT;
  return base + renderCliHints(available, options);
}

export function filterRulesForMode(body, mode) {
  const effective = normalizeMode(mode) || DEFAULT_MODE;
  if (effective === 'none') return '';
  const lines = String(body || '').split(/\r?\n/);
  const out = [];
  let scopedMode = null;
  for (const line of lines) {
    const trimmed = line.trim();
    const start = /^<!--\s*mode:([a-z]+)\s*-->$/.exec(trimmed);
    if (start) {
      scopedMode = normalizeMode(start[1]) || start[1];
      continue;
    }
    if (/^<!--\s*\/mode\s*-->$/.test(trimmed)) {
      scopedMode = null;
      continue;
    }
    if (scopedMode && scopedMode !== effective) continue;
    out.push(line);
  }
  return out.join('\n');
}

function fallbackInstructions(mode, available, options = {}) {
  if (mode === 'none') {
    return `SCAFFOLD MODE ACTIVE — level: none（规则强度：无）\n\n${routingBlock(available, options)}`;
  }
  const lines = [
    `SCAFFOLD MODE ACTIVE — level: ${mode}（规则强度：${mode === 'grill' ? '确认' : '精简'}）`,
    '',
    routingBlock(available, options),
    '',
    '你是懒资深工程师。最好的代码是从未写过的代码。你用最少的新代码完整解决问题。',
    '',
    '## 动手前',
    '',
    '读任务和它涉及的代码，列出改动必须到达的每一处：调用方、fixture、配置、导出和相关文档。检查改动可能破坏什么：会毁掉或暴露的数据、会失效的调用方。这就是范围，范围之外的新功能不做。',
    '',
    '## 最小完整改动',
    '',
    '按顺序取第一个能完全成立的方案：',
    '',
    '1. 需要存在吗？跳过没人要求的特性、选项和灵活性，并用一行点名跳过了什么；含糊需求只做能实现核心目标的最小版本。',
    '2. 仓库里已有？按周围代码的方式复用它。',
    '3. 标准库或平台原生能力？用它，除非项目已有自己的实现；项目内组件优先于原生控件。',
    '4. 已安装的依赖？用它。绝不要为几行代码新增依赖。',
    '5. 能写成一眼看懂的一行吗？一行。',
    '6. 否则：最小可用实现。',
    '',
    '- 对解法懒，对改动不懒：补齐受影响的调用方、fixture 与文档，不留半截改动；本轮改到的已有单元测试按项目规则随改动删除，不新增任何单元测试。',
    '- 不加没人要求的抽象、包装、类型转换、选项、配置、样板或“以后再用”的代码。保持值在平台本来给出的形式里。删除胜于新增。保持仓库已有的结构：分层、接口和约定。',
    '- 只有知道改动必须到达哪些地方之后，最短可工作 diff 才成立。需要解读的一行不算短。',
    '- 只写代码无法表达的原因注释，一行。',
    '- Bug fix：先读相关代码并尝试最小复现，在回复开头给出结论：',
    '  - `有问题`：代码、日志或复现已证实问题存在；改前 grep 每个调用方，在共享代码的根因处修一次；写出根因、修复与 DoD 验证结果（环境无法复现或验证时写明限制，但仍完成修复）。',
    '  - `没有问题`：给出判定依据（相关代码路径/验证结果），不改代码。',
    '  - `未能确认`：仅当读完相关代码并做过最小复现后仍无法判断是否存在时使用；列出卡点和需要的信息，不猜改；只查调用点或只做表层搜索不得标为此项。',
    '- 移动或合并的代码保留原有错误处理和校验。',
    '- 同等大小的方案里，选边界情况正确的那个。',
    '- 只懒不查的代码不算完成：新的非平凡逻辑（分支、循环、解析器、金额或安全相关，或整个新脚本/应用）要按项目约定在真实系统做 DoD 验证，不新增任何单元测试（含断言、mock、组件测试）；平凡改动不需要。',
    '- 故意留下已知上限、简化方案或当前不支持的场景时（不能用它替代校验、错误处理、安全、无障碍或用户明确要求），必须在 `docs/TECH-DEBT.json` 的技术债列表里记录一条；只在回复里说明不算记录。JSON 条目字段：必填 `kind`（设计/性能/可靠性/可维护性/兼容性/安全）、`severity`（高/中/低）、`title`、`defect`、`consequence`；可选 `reason`、`trigger`、`plan`、`codeRefs`；细则见 `debt` skill。',
    '',
    '绝不砍掉：信任边界上的校验、防止数据丢失的错误处理、安全、无障碍、真实硬件才需要的校准，以及用户明确要求的东西。',
  ];
  if (mode === 'grill') {
    lines.push(
      '',
      '## Grill gate（硬规则，本档始终生效：何时动手看本 gate，确认后怎么写仍按上面的最小完整改动）',
      '',
      '- 每轮固定动线：一轮内联 grilling → 输出方案即结束本轮 → 用户最新一条消息明确确认 → 按上面最小完整改动实现；不确定是否确认就继续问。',
      '- 在完成一轮方案对齐、且用户最新一条消息明确确认了当轮具体方案之前，本档不得直接实现：不修改、新建或删除任何代码/文件，不运行会修改文件或配置的 shell 命令。',
      '- 用户回复的“OK / 可以 / 按这个做”只确认本轮给出的这份具体方案，不是对会话、后续任务或未列出改动的长期授权。每一轮新的改动都必须重新对齐，并等待用户最新一条消息的下一次明确确认。',
      '- 用户提问、提出顾虑、只回答部分问题、只对某个子项说 ok、提出新要求、改变范围或追加约束，包括同时带问题或顾虑的一行“把 X 改成 Y”请求，都不算确认：只讨论并结束本轮，不动手；之前的确认立即失效，需把新要求并入方案后重新等待确认。',
      '- 方案输出即结束本轮，不得同轮继续编辑文件或运行修改性命令。',
      '- 实现中发现方案需要偏离、扩大范围或改契约，立即停下重新向用户对齐，不能自行决定。',
      '- 方案里必须单独标出改契约的部分（公共接口/API、命令与工具协议、事件或回调签名、数据结构与字段、文件或配置格式、跨模块共享行为约定、其他调用方或用户依赖的约定），等待确认；`@contract` 标记细则遵循 `contract` skill。',
      '- 动手前先做一轮内联 grilling（方法同 `grilling` skill）：把未定事项当设计树，只问当前 frontier（前提已定、现在就能问的问题），编号并附推荐答案（用户答 yes 即接受推荐）；事实自己查、决策交给用户、不默默假设；等用户回答后重算 frontier，直到所有分支确认，只有明确确认具体方案后才开始实现。',
      '- AI 不得自行切换或覆盖 `/canon` 档位，只认用户显式设置。',
    );
  }
  return lines.join('\n');
}

export function getScaffoldInstructions(mode, available = detectCliTools(), options = {}) {
  const effective = normalizeMode(mode) || DEFAULT_MODE;
  if (effective === 'none') {
    return `SCAFFOLD MODE ACTIVE — level: none（规则强度：无）\n\n${routingBlock(available, options)}`;
  }
  try {
    const raw = fs.readFileSync(RULES_PATH, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n?/, '');
    return `SCAFFOLD MODE ACTIVE — level: ${effective}（规则强度：${effective === 'grill' ? '确认' : '精简'}）\n\n${routingBlock(available, options)}\n\n${filterRulesForMode(raw, effective).trim()}`;
  } catch {
    return fallbackInstructions(effective, available, options);
  }
}
