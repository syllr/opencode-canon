// Plan agent guidance for the scaffold plan-* skills (only while project enabled).

import { homedir } from 'node:os';
import path from 'node:path';

export function planDirectory() {
  return path.join(homedir(), '.opencode', 'plan');
}

function planGuidanceText(dir) {
  return [
    '【Plan Skills】',
    `${dir} 下的 plan：新建用 plan-add，修改用 plan-edit，拆分/合并/收尾用 plan-tidy，查看/选择/删除用 plan-manage。`,
  ].join('\n');
}

export function appendPlanGuidance(agent, dir = planDirectory()) {
  const current = agent?.instructions?.selected;
  if (typeof current !== 'string') return false;
  const hint = planGuidanceText(dir);
  if (current.includes(hint)) return false;
  agent.instructions = {
    ...agent.instructions,
    selected: `${current.trimEnd()}\n\n${hint}`,
  };
  return true;
}

export function removePlanGuidance(agent, dir = planDirectory()) {
  const current = agent?.instructions?.selected;
  if (typeof current !== 'string') return false;
  const hint = planGuidanceText(dir);
  if (!current.includes(hint)) return false;
  agent.instructions = {
    ...agent.instructions,
    selected: current.replace(`\n\n${hint}`, '').trimEnd(),
  };
  return true;
}
