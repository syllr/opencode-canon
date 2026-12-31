---
name: plan-manage
description: 查看、选择或删除当前项目（~/.opencode/plan 按 project 归属）的 plan 时使用：列出计划表格、选定后续对话依据的计划、确认后删除。
---

# 管理 Plan（查看 / 选择 / 删除）

工具未在 Code Mode catalog 列出时，先在 `execute` 里 `search({ query: 'tools.plan' })` 获取签名再调用 `tools.plan.*`。

## 查看列表

- 用 `tools.plan.list` 列出全局 `~/.opencode/plan/` 下 `project` 等于当前工作区绝对路径的 Markdown 计划，不列其他项目的计划；不要自己扫目录。
- 向用户展示计划路径（`Plan 文件` 表格列、`当前 plan：`、删除确认与回报）时用 Markdown 超链接（如 `[~/.opencode/plan/login-refactor.md](~/.opencode/plan/login-refactor.md)`），不要用行内代码或纯文本。
- 生成 Markdown 表格：`Plan 文件`（路径）/ `标题` / `修改时间` / `状态`（按任务统计：未做、未完成、已做、跳过；非模板计划可留空）/ `大小`，按修改时间从新到旧排。
- 目录不存在或没有文件时直接说明；不要增减表格内容。

## 选择当前 plan

- 按文件名或标题匹配；为空/多个候选时列出候选让用户选，不要猜。
- 选中后先用 `tools.plan.read` 完整读取文件；回复开头写 `当前 plan：<路径>`，再给简短摘要（目标、当前任务状态、待决项）。
- 后续凡提到“当前 plan”以该文件为准；上下文不确定时重新读取；这一步不修改文件。

## 删除 plan

- 只处理全局 `~/.opencode/plan/` 中 `project` 归属当前工作区的计划；匹配不唯一时列出候选，不删任何东西。
- 先说明完整路径及需清理的引用（用自然语言，不要贴 Markdown 原文），等用户确认一次后用 `tools.plan.remove` 删除并回报（不要用 shell `rm`，工具会校验计划归属当前工作区）。
