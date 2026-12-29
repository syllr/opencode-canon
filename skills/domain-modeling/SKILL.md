---
name: domain-modeling
description: "维护领域模型文档（docs/L2/DOMAIN-MAP.json、各业务域 docs/L2/<域>/DOMAIN.json）、统一术语 GLOSSARY.json 与架构决策 ADR（docs/adr/）。写/更新领域模型、聚合根、不变量、状态机、领域事件、跨域术语或记录架构决策时用。域名与目录名保持一致；领域模型与业务、架构、数据模型对齐时用。"
---

# domain-modeling — 领域模型、术语与决策

## 管辖区

- `docs/L2/DOMAIN-MAP.json`（type `domain-map`）：业务域清单（`key` 为域目录名）、类型（核心/支撑/通用）、职责、核心聚合、域间依赖与模块关系；复杂映射图用 archify HTML 资产放 `docs/L2/assets/`。
- `docs/L2/<域>/DOMAIN.json`（type `domain`）：按聚合根分章，每个聚合只写职责边界、简短业务规则、状态语义（states + transitions）与领域事件；不写属性表、类图、方法级领域操作表与载荷细节。域名目录名与代码包名一致。
- `docs/GLOSSARY.json`（type `glossary`）：只放术语，不放规范/设计/spec；术语有定义与别名，跨上下文撞名时逐上下文写清含义。
- `docs/adr/NNNN-<slug>.md`：只记录真正重要的架构决策，保持 Markdown。

## 流程

1. **先读模板**：`assets/domain-map.template.json`（总文档）、`assets/domain.template.json`（域文档）；GLOSSARY 用 `assets/glossary.template.json`，ADR 用 `assets/adr.template.md`。字段骨架以模板为准；2 空格缩进、稳定顺序、不留占位。
2. 扫描目标位置与既有文档，保留仍有效的事实；读 L1 `BUSINESS.json` / `CAPABILITY.json`、相关代码（File:Line）、架构与数据模型事实；不臆造对象。
3. 先定业务域边界与域间关系，再按每个业务域生成/更新 `DOMAIN.json`；聚合数量应与数据模型（一个聚合一个数据模型）对齐。
4. 每个聚合的职责边界、关键规则、状态语义与领域事件必须能回到代码或上游文档；跨聚合只按标识引用，不复制字段定义。
5. 术语：跨域会撞名或同义不同名的术语才进 `GLOSSARY.json`；单域术语写在该域 `DOMAIN.json`；`DOMAIN-MAP.json` 的模块关系表迁出模块关系事实，不再重复维护。
6. 业务域新增/删除/合并时同步 `DOMAIN-MAP.json` 的清单、依赖与各域目录；同步数据模型、架构模块与业务能力引用。
7. 完成后按模板与 schema 校验核对；机械检查用 `/docs-check`；不自动 commit / push。

## ADR 规则

- 只有**三条同时满足**才写 ADR：① 难以回退（改起来代价大）；② 不看上下文会让人意外；③ 确有真实取舍（存在被放弃的可行方案）。
- 其他决策与过程性内容归 git 历史，ADR 不是变更日志。
- 决策被推翻时新增 ADR 并互相链接 supersede；**旧 ADR 不删除**，状态改 `superseded`。模板 `assets/adr.template.md`。
- 状态取值：`proposed` / `accepted` / `superseded` / `deprecated`；编号四位递增（`0001-`）。

## 完成判定

- `DOMAIN-MAP.json` 的业务域清单、依赖关系与各域目录实际存在的 `DOMAIN.json` 一一对应；`key` 与目录名一致；类型与依赖方向与业务/架构一致。
- 每份 `DOMAIN.json` 按聚合输出规则、状态语义与领域事件，无属性/操作明细等模板外内容；状态迁移带 `fromLabel`/`toLabel` 与触发条件。
- `GLOSSARY.json` 只有术语；不再保留已迁出的模块关系表。
- ADR 满足三条件、编号连续、状态合法，supersede 链接双向可查。

## 边界

- 不写存储形态与表结构（`project-docs` 数据模型分支）；不写应用划分与技术选型（`project-docs` 架构分支）；不写业务能力清单（`project-docs` 业务分支）。
- GLOSSARY 禁止膨胀成 spec；ADR 不记录日常小修与容易回退的选择。
