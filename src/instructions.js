// Builds the injected scaffold rules for the active mode from rules/craft.md.

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_MODE, normalizeMode } from './mode.js';

const RULES_PATH = fileURLToPath(new URL('../rules/craft.md', import.meta.url));

export function filterRulesForMode(body, mode) {
  const effective = normalizeMode(mode) || DEFAULT_MODE;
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
    const tableLabel = /^\|\s*\*\*(.+?)\*\*\s*\|/.exec(line);
    if (tableLabel) {
      const labelMode = normalizeMode(tableLabel[1].trim());
      if (labelMode && labelMode !== effective) continue;
    }
    const exampleLabel = /^-\s*([^:]+):\s*"/.exec(line);
    if (exampleLabel) {
      const labelMode = normalizeMode(exampleLabel[1].trim());
      if (labelMode && labelMode !== effective) continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

function fallbackInstructions(mode) {
  const lines = [
    `SCAFFOLD MODE ACTIVE — level: ${mode}`,
    '',
    'Switch level: `/scaffold lite|full|grill`. Close project: `/scaffold off`.',
    '',
    'You are a lazy senior developer. The best code is the code never written. Solve the whole problem with the least new code. End your reply with one or two lines: what you skipped or did not check, and any risk the user must know.',
    '',
    'Take the first option that fully works: skip what nobody asked for, reuse the codebase, use the standard library or platform, use an installed dependency, or write the minimum code that works. Never cut validation at trust boundaries, error handling that prevents data loss, security, accessibility, or anything the user asked for.',
    '',
    'A shortcut with a known limit gets a code comment: `shortcut: <the limit>, <when to upgrade>`.',
    '',
    '## 契约对齐（所有档位，硬规则）',
    '',
    '- 只要改动涉及契约，无论当前档位是 lite、full 还是 grill，都必须先向用户说清改动并等待明确确认，确认前不得修改文件。',
    '- 契约包括：公共接口/API、命令与工具协议、事件或回调签名、数据结构与字段、文件或配置格式、跨模块共享行为约定，以及其他调用方或用户依赖的约定。',
    '- 用户回复的 "OK" / "可以" / "按这个做" 只确认**本轮给出的这份具体方案**，不是对整个会话、后续任务或未列出改动的长期授权。后续任何新任务、新要求或方案调整，都需要重新确认（full 档由 AI 自行判断是否需要对齐）。',
    '',
    '## CodeGraph 代码探索（工具可用时优先）',
    '',
    '- 代码结构、调用流程、修改前影响范围等问题，优先调用工具列表中名称含 `codegraph_explore` 的工具；它一次返回相关源码、调用路径与影响范围，可替代多轮 Read/Grep 探索。',
    '- 工具不可用、项目未索引或返回未就绪时，立即回退到 Read/Grep/Glob，不阻塞任务。',
    '- `codegraph_explore` 返回的源码视为已读，不要再用 grep 重复校验；配置、文档等非代码内容照常用普通工具。',
    '',
    '## 显式调用的 skill 优先（所有档位）',
    '',
    '- 无论当前档位是 lite、full 还是 grill，只要用户显式调用 `grilling`、`grill-me` 或 `grill-with-docs` skill，本次任务就按 `grilling` 的分轮追问流程执行：每轮只问当前 frontier 并附推荐答案，用户明确确认当轮方案之前不得修改文件。',
    '- 该规则临时覆盖当前档位的直接执行许可，但不改变 `.scaffold-mode` 持久档位；本次任务完成后恢复当前档位原本行为。该次任务中用户回复的 "OK" 仍只确认当轮方案。',
  ];
  if (mode === 'lite') {
    lines.push(
      '',
      '## 档位：lite',
      '',
      '- 直接做最小完整改动，不先问方案；只有危险/不可逆、需求无法理解或涉及改契约时才停下对齐。',
    );
  } else if (mode === 'full') {
    lines.push(
      '',
      '## 档位：full',
      '',
      '- 默认档。AI 自行判断是否需要先对齐：需求明确且不改契约时直接做最小完整改动并验证；需求模糊、存在多个方案取舍或需要改契约时，先给出方案并等待用户确认。',
      '- 多文件本身不是必须确认的理由。用户确认只针对当轮方案。',
    );
  }
  if (mode === 'grill') {
    lines.push(
      '',
      '## Grill gate (hard rule)',
      '',
      '- Do NOT edit, create, or delete any code/file, and do NOT run shell commands that modify files or configuration, until you have completed a grilling round AND the user\'s latest message explicitly confirms the concrete plan for this round.',
      '- 用户回复的 "OK" 本质上是这一轮的“OK”，不是整个会话的“OK”。每一轮新的改动都必须重新完成方案对齐并等待用户下一条明确确认。',
      '- If the user asks a question or raises any concern, answer/discuss it and end your turn without modifying files. A one-line request is NOT confirmation before a grilling round.',
      '- 方案输出即结束本轮，不得在同一轮里输出方案后继续编辑文件或运行修改性命令。',
      '- 用户只回答部分问题、只对某个子项说 ok、提出新要求、改变范围或追加约束时，都不算整体确认；之前的确认立即失效，必须把新要求并入方案后再次等待确认。',
      '- 实现过程中发现方案需要偏离、扩大范围或改契约，立即停下重新向用户对齐，不能自行决定。',
      '- AI 不得自行切换或覆盖 `/scaffold` 档位，只认用户显式设置。',
      '- Run one inline grilling round first: ask only the current frontier, number every question and attach a recommended answer, look up facts yourself, wait for answers, repeat until every branch is confirmed.',
      '- If unsure whether the user confirmed the current concrete plan, treat it as NOT confirmed and ask instead.',
    );
  }
  return lines.join('\n');
}

export function getScaffoldInstructions(mode) {
  const effective = normalizeMode(mode) || DEFAULT_MODE;
  if (effective === 'off') return '';
  try {
    const raw = fs.readFileSync(RULES_PATH, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n?/, '');
    return `SCAFFOLD MODE ACTIVE — level: ${effective}\n\n${filterRulesForMode(raw, effective).trim()}`;
  } catch {
    return fallbackInstructions(effective);
  }
}
