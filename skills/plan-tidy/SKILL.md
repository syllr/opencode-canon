---
name: plan-tidy
description: 整理当前项目（~/.opencode/plan 按 project 归属）的计划：拆分、合并或收尾；所有计划均为 Markdown，保持自由结构。
---

# 整理 Plan（拆 / 合 / 收尾）

拆、合、删前只给方案（用自然语言说明涉及的 plan 文件、归属、任务变化与影响，不要贴 Markdown 原文），问用户确认边界并结束本轮，等待用户明确确认后再动文件；只动相关文件，不写历史/变更记录。不要用 `question` 工具代替等待。工具未在 Code Mode catalog 列出时，先在 `execute` 里 `search({ query: 'tools.plan' })` 获取签名再调用。

- 用 `tools.plan.read` 读取目标计划；拆分/合并后的计划用 `tools.plan.write` 整篇写入；删除用 `tools.plan.remove`；只动确认过的文件。
- 所有计划位于全局 `~/.opencode/plan/`，只处理 `project` 归属当前工作区的 Markdown 文件；保留 frontmatter `template: opencode-canon/plan` + `project` 与 `- [ ] / - [~] / - [x] / - [-]` 任务标记。
- 向用户说明涉及的 plan 路径（方案、子计划表、合并/删除/归档回报）时用 Markdown 超链接（如 `[~/.opencode/plan/login-refactor.md](~/.opencode/plan/login-refactor.md)`），不要用行内代码或纯文本。

## 拆

- 一个计划包含多个可独立交付/验证的目标，或跨明显独立子系统时，给出子计划表（文件名/标题/目标/验收/依赖），确认后拆。
- 子计划放在同目录，文件名 `<母名>-<子名>.md`；每份都满足 frontmatter 约定。
- 母计划可保留为总览（继续兼容模板）或按用户意见删除；不要留下无效引用。

## 合

- 多个计划目标/范围重叠或互相依赖时，先列目标/范围/未完成项/冲突点，给合并方案。
- 确认后保留一份计划文件（通常范围最大或用户指定），合并范围、验收与任务；用 `tools.plan.remove` 删除旧文件；不要写“合并自某某”。

## 收尾

- 用户说完成或任务全为 `[x]` 时，先去代码/文档核实，不只看勾选。
- 确认完成后用 `tools.plan.remove` 删除已完成的计划文件（或按用户要求保留/归档）；不留“已完成基线”；检查并清理其他文件的引用。
