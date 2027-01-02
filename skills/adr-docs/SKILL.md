---
name: adr-docs
description: "维护架构决策 ADR（docs/adr/**，type: adr）：记录、修改、拆分/合并、移动/重命名、清理过时决策与校验决策树时用。目录树即父子关系，父决策列子决策，子决策不反向链接父决策，当前有效决策集合；模板在 adr-docs/assets/adr.template.md。"
---

# adr-docs — 架构决策记录

## 定位与管辖

- 管辖 `docs/adr/**`（type `adr`）：当前有效架构决策树；目录结构即父子关系。
- 只记录重要技术决策：难以回退、不看上下文会意外、确有真实取舍；日常小修与容易回退的选择不写 ADR，归代码或 git 历史。
- 目录规则：
  - 顶层：`docs/adr/<slug>/<slug>.md`
  - 子决策：`docs/adr/<父slug>/children/<子slug>/<子slug>.md`，可继续 `children/` 递归
  - slug 用小写短横线；目录名与文件名一致；slug 唯一。
- 模板：先读 `assets/adr.template.md`，不要凭记忆写结构。
  - frontmatter：`type: adr`、`title`、`description` 必填，`日期` 可选。
  - 正文：必填 `## 决策`；可选 `## 原因或背景`、`## 考虑过的选项`、`## 影响`、`## 子决策`、`## 相关决策`。
  - 父决策用 `## 子决策` 列直接子决策的相对链接；`## 相关决策` 只用相对链接写跨枝决策网络；子决策不反向链接父决策。
- ADR 是当前有效决策集合，不是只增不减的历史账本：决策过时直接全局 GC（重写、合并、拆分、移动、删除），不留旧 ADR、不保留「已废弃 / 已迁移」占位；不建 README 索引或额外 DESIGN 文档。

## 工作流

1. **读现状**：读 `assets/adr.template.md`；先用 `tools.context.index({ type: 'adr' })`（或 `type: 'all'`）查看决策树、引用与全仓 issues，再用 `tools.adr.list` 读取整棵树、引用与结构问题；按需读相关 L1/L2、DOMAIN 与代码事实，不臆造。
2. **确定改动**：判断新增决策、修改、拆分/合并、移动/重命名或过时 GC；确定父子关系与相关决策链接；父决策列子决策，子决策不反向链接。
3. **读写 ADR**：
   - 读单篇用 `tools.adr.get`（格式非法抛错）；写入用 `tools.adr.write` 提交完整候选稿（校验现有文档与工作区，不合法抛错不落盘，通过后原子写回）。
   - 新建 / 移动 / 重命名可用结构化操作 `tools.adr.create` / `move` / `rename`；移动或重命名后核对父决策与相关决策链接。
   - 已有非法文档才用底层文本工具修复，修复后再校验复验。
4. 写前用自然语言向用户说明决策标题、路径、父子/相关关系与改动要点；路径用 Markdown 超链接，不贴 Markdown 原文；用户明确确认后再写入；不自动 commit / push。

## 解析与完成判定

- 目录树符合 `docs/adr/<slug>/<slug>.md` + `children/<子slug>/<子slug>.md` 规范；目录名与文件名一致、slug 唯一。
- 每个 ADR 有 H1 与 `## 决策`；frontmatter `type: adr` / `title` / `description` 合法；引用可解析；无缺少父决策。
- 父子只向下依赖，子决策不反向链接父决策；过时决策已全局 GC。
- `tools.adr.list` 与 `tools.context.index({ type: 'adr' })` 无 issues 才算完成。

## 边界

- 不写领域本体/边界/实体（`domain-docs`）、Data（`data-docs`）、术语（`glossary-docs`）、流程（`flow-docs`）、L1/L2（`project-docs`）、其他子目录 `AGENTS.md`（`agent-guide`）；`docs/AGENTS.md` 归 `project-docs`。
