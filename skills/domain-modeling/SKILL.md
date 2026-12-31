---
name: domain-modeling
description: "维护领域模型文档（各业务域 docs/L2/<域>/DOMAIN.md）、统一术语 docs/GLOSSARY.md 与架构决策 ADR（docs/adr/）。写/更新领域模型、职责边界、业务规则、领域事件、跨域术语或记录架构决策时用。域名与目录名保持一致；领域模型与业务、架构、数据模型对齐时用。"
---

# domain-modeling — 领域模型、术语与决策

## 管辖区

- `docs/L2/<域>/DOMAIN.md`（type `domain`）：按业务域成篇，有明确域级边界时可在 `## 聚合` 前写 `## 边界说明`；每个聚合只写职责边界、业务规则（用 Markdown 有序列表编号）与领域事件；状态语义归对应域 `DATA-MODEL.md` 的模型下；不写属性表、类图、方法级领域操作表与载荷细节。域名目录名与代码包名一致。
- `docs/GLOSSARY.md`（type `glossary`）：只放术语，不放规范/设计/spec；术语有定义与别名，跨上下文撞名时逐上下文写清含义。
- `docs/adr/NNNN-<slug>.md`：只记录真正重要的架构决策，保持 Markdown。
- 业务域地图（`docs/L2/architecture/domain-relations.md`）的域间关系由 `analyze-module-relations` 按代码维护，不在本 skill 维护。

## 流程

1. **先读模板**：域、术语与 ADR 模板在本 skill 的 `assets/domain.template.md`、`assets/glossary.template.md`、`assets/adr.template.md`。`DOMAIN.md` / `GLOSSARY.md` 的 frontmatter 只写 `type` 与 `title`；`ADR` 按 `assets/adr.template.md` 使用 `状态` / `日期` 字段；正文用标题、表格、列表与 Mermaid 代码块；不写 JSON。
2. 扫描目标位置与既有文档，保留仍有效的事实；读 L1 `docs/L1/business/*.md`、相关代码（File:Line）、架构与数据模型事实；不臆造对象。
3. 先定业务域边界与域间依赖，再按每个业务域生成/更新 `DOMAIN.md`；聚合数量应与数据模型（一个聚合一个数据模型）对齐。
4. 每个聚合的职责边界、关键规则与领域事件必须能回到代码或上游文档；跨聚合只按标识引用，不复制字段定义。
5. 术语：跨域会撞名或同义不同名的术语才进 `docs/GLOSSARY.md`；单域术语写在该域 `DOMAIN.md`。
6. 领域事件写实际业务事实，格式 `- {事件名}：{触发时机与结果}`，来源只取状态迁移、业务规则中的关键状态变化与对外业务结果，不写技术消息与内部步骤；无事件的聚合省略 `#### 领域事件` 整节，不写「无」，但每个业务域至少要有实际领域事件。
7. 业务域新增/删除/合并时同步各域目录；同步数据模型、架构模块与业务能力引用；域间关系按 `analyze-module-relations` 维护；不另建其他地图文件。
8. 完成后按模板核对；内容文档直接用普通文本文件读写（需要清单时列 `docs/**/*.md`）；不自动 commit / push。
9. 向用户确认或汇报文档生成、更新、清理时，用自然语言说明业务域、文档路径、聚合/术语改动要点与流程，不贴 Markdown 原文；路径用 Markdown 超链接（如 `[docs/GLOSSARY.md](docs/GLOSSARY.md)`），不要用行内代码或纯文本；用户明确确认前不写入。

## ADR 规则

- 只有**三条同时满足**才写 ADR：① 难以回退（改起来代价大）；② 不看上下文会让人意外；③ 确有真实取舍（存在被放弃的可行方案）。
- 其他决策与过程性内容归 git 历史，ADR 不是变更日志。
- 决策被推翻时新增 ADR 并互相链接 supersede；**旧 ADR 不删除**，状态改 `superseded`。模板 `assets/adr.template.md`。
- 状态取值：`proposed` / `accepted` / `superseded` / `deprecated`；编号四位递增（`0001-`）。

## 完成判定

- 每个业务域目录均有 `DOMAIN.md`；域目录名与代码包名、业务域 key 一致；领域模型与业务、架构、数据模型一致。
- 每份 `DOMAIN.md` 有域级边界时在 `## 聚合` 前写 `## 边界说明`；按聚合输出有序列表业务规则与领域事件，无状态语义、属性/操作明细等模板外内容；领域事件为 `- {事件名}：{触发时机与结果}` 的实际业务事实，不出现「无」占位，整个域至少有一条事件；状态语义在对应域 `DATA-MODEL.md` 的模型下（状态迁移带起始/目标标签与触发条件）。
- `docs/GLOSSARY.md` 只有术语。
- ADR 满足三条件、编号连续、状态合法，supersede 链接双向可查。

## 边界

- 不写存储形态与表结构（`project-docs` 数据模型分支）；不写应用划分与技术选型（`project-docs` 架构分支）；不写业务能力清单（`project-docs` 业务分支）。
- GLOSSARY 禁止膨胀成 spec；ADR 不记录日常小修与容易回退的选择。
