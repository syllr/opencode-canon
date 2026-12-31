---
name: plan-add
description: 在 opencode-canon 计划模板下为当前项目新建 Markdown plan 时使用（写入 ~/.opencode/plan 并用 project 归属）；只规范归属与固定模板，内容保持灵活。
---

# 新建 Plan

## 位置与归属

- 写入全局 `~/.opencode/plan/`，靠计划 frontmatter 的 `project` 归属当前项目；不写项目内目录。
- 文件名用小写英文连字符 slug，如 `login-refactor.md`，不与已有文件冲突。
- 读写用插件 `tools.plan.*` 工具：创建/整篇写入用 `tools.plan.write`，读取用 `tools.plan.read`，列出用 `tools.plan.list`，删除用 `tools.plan.remove`；不要手写 `~/.opencode/plan` 文件。工具未在 Code Mode catalog 列出时，先在 `execute` 里 `search({ query: 'tools.plan' })` 获取签名再调用。
- 向用户说明或汇报时，计划路径用 Markdown 超链接（如 `[~/.opencode/plan/login-refactor.md](~/.opencode/plan/login-refactor.md)`），不要用行内代码或纯文本。

## 格式（Markdown）

- 起始模板见 `assets/plan.template.md`。
- frontmatter 必须包含：
  - `template: opencode-canon/plan`
  - `project: <当前项目工作区绝对路径>`
- 标题用正文第一行一级标题 `# ...`。
- 模板只是规范化起点：章节可改名、合并、增删、换序，也可按业务使用阶段/模块/用户故事等任意结构。
- 任务用标准 Markdown 标记，且可出现在任意章节：`- [ ]` 未做、`- [~]` 未完成、`- [x]` 已做、`- [-]` 跳过。
- 需要图时直接写 Mermaid 代码块。
- 计划点击在面板右侧显示 H1–H6 可折叠标题骨架；点击标题进入原生文件 tab 的源码/文本视角并定位标题行（全局 `~/.opencode/plan` 计划受宿主限制为预览）；「打开」按钮进入原生 Markdown 渲染预览。

## 流程

1. 主题和内容不明确时先问用户；不把事实问题丢给用户。
2. 文件名与项目路径明确后，先用自然语言说明计划标题、归属项目、文件名、章节与任务流程及要点（不要贴 Markdown 原文），结束本轮，等待用户在下一条消息明确确认；确认前不得调用 `tools.plan.write` 或写入 `~/.opencode/plan/`，不要用 `question` 工具代替等待，也不要在同一条回复里说明后直接写入。
3. 只写当前仍然有效的内容：目标/范围/验收/约束、任务状态与必要的关键决策；不写修改历史，不臆造未确认结论。
4. 写入前内容重叠时按 `plan-tidy` 处理，不覆盖已有文件。
