---
name: plan-edit
description: 修改当前项目（~/.opencode/plan 按 project 归属）已有 plan 时使用。同步最新结论、维护任务状态，保持 Markdown 自由结构。
---

# 编辑 Plan

- 工具未在 Code Mode catalog 列出时，先在 `execute` 里 `search({ query: 'tools.plan' })` 获取签名再调用 `tools.plan.*`。
- 只改全局 `~/.opencode/plan/` 中 `project` 归属当前工作区的 Markdown 计划（`.md`）；文件名/标题匹配不明确时先 `tools.plan.list` 列出候选让用户选，不要猜。
- 读取用 `tools.plan.read`；整篇写入用 `tools.plan.write`；不要手写 `~/.opencode/plan` 文件。
- 向用户说明或汇报时，计划路径用 Markdown 超链接（如 `[~/.opencode/plan/login-refactor.md](~/.opencode/plan/login-refactor.md)`），不要用行内代码或纯文本。
- 保留已有正文结构；frontmatter 保留 `template: opencode-canon/plan` 与 `project`；任务状态使用 `- [ ]` 未做、`- [~]` 未完成、`- [x]` 已做、`- [-]` 跳过。需要图时直接写 Mermaid 代码块。
- 只保留当前有效内容；被推翻的旧方案与修改历史直接删掉，用最新结论覆盖。
- 修改前先读完整目标文件；明确要改什么，没说明先问用户。
- 改之前先用自然语言说明要改的章节、任务变化与影响（不要贴 Markdown 原文），并结束本轮，等待用户在下一条消息明确确认后再调用 `tools.plan.write`；确认前不写文件，不顺手改无关内容，不要用 `question` 工具代替等待，也不要在同一条回复里说明后直接写入。
