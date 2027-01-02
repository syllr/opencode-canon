---
name: data-docs
description: "维护实体 Data 文档 docs/DOMAIN/<域>/data/<实体>.md（type: data）：物理源、字段、状态语义与同域物理关联；新建、更新、校验实体物理数据时用。模板在 data-docs/assets/data.template.md。"
---

# data-docs — Data（实体物理源）

## 定位与管辖

管辖 `docs/DOMAIN/<域>/data/<实体>.md`（type `data`，仍叫 Data）；每个实体一篇、同域平铺，不再有域汇总文档或模型目录嵌套。Data 不是业务实体本体，而是实体下的物理数据/物理源：一个实体可在同一篇 Data 里列多个物理源。

- 模板：先读 `assets/data.template.md`，不要凭记忆写结构；frontmatter 必填 `type: data`、`title`、`description`（一句话说明该实体的物理数据与主要来源）。
- 读各域 `DOMAIN.md`（实体、属性、关系与职责）、架构文档的存储结论、代码中的 schema / 迁移 / 同步事实。
- 每篇只讲一个实体的物理数据：frontmatter `title` 与正文 H1 都是 `{实体名}`；正文直接从 `## 物理源` 开始，不写域标题、`## 数据模型` 包装或模型清单总结段。
- `## 物理源` 用无序列表列出该实体的多个物理源（`- {存储介质} `{表 / 文件}`：{用途}（{构建方式}）。`）；状态机写 `## 状态语义`（状态行 + 状态表；仅多个状态机时用 `### {状态机名}` 区分），无状态机的实体不写该节、不写“无状态机”占位，不写数据资产表、存储实体表、实体关系图与数据流转图；不写逐字段/键模式大表。
- `## 字段` 写物理字段清单：每行严格 ``- `字段名`（类型，必填|可选）：说明``，字段事实来自代码/schema，不臆造；多物理源可在说明中注明来源；没有可证实字段可省略本节；`## 物理关联` 中出现的源字段名必须在 `## 字段` 中列出。
- 物理源关联用 `## 物理关联` 的相对链接表达，类型固定 `归属 / 引用 / 派生`：每行 `- {归属|引用|派生} → 字段 `{字段名}` → [{目标实体}](相对链接)：{说明}`；只能指向同域其他 `{实体}.md`（不能指向自身），跨域字段引用不写进 Data 物理关联（跨域关系写 DOMAIN 实体 `#### 关系` / `#### 事件`）；关系事实来自代码/schema，不臆造。归属表示从属/租户隔离/组成，引用表示使用、记录或绑定独立目标，派生表示由目标实时推导的只读结果。
- 运行时实例（Instance）不写进 Data 文档；实例由物理源承载，实体侧用 `实例标识` 声明业务键。共享 Data 文档按实体拆成每实体一篇。
- 存储实体可追溯到领域实体/属性；存储选型理由归 ADR（`adr-docs`），当前选型事实归架构文档基础设施（`project-docs`），领域语义归实体 `DOMAIN.md`（`domain-docs`），本 skill 只写物理源、状态语义与物理关联。

## 工作流

1. **读现状**：读 `assets/data.template.md`、目标 `docs/DOMAIN/<域>/data/<实体>.md`、同域 `DOMAIN.md`、架构文档的存储结论与代码中的 schema / 迁移 / 同步事实；先用 `tools.context.index`（按需传 `type: 'data'` 或 `'all'`）查看数据索引与全仓 issues，再用 `tools.data.list` / `tools.data.get` 读取；`get` 遇格式非法抛错。
2. **检查归属**：确认目标实体已在同域 `DOMAIN.md` 的 `## 实体` 中声明，实体 `物理源：` 链接指向本文档；若缺实体或需改领域关系，交给 `domain-docs` 处理。
3. **写入**：用 `tools.data.write` 提交完整候选稿（校验失败抛错且不落盘，通过后原子写回）；需要高频结构化改动时可用 `tools.data.add_field` / `add_relation` / `rename` 等结构化操作；已有非法文档才用底层文本工具修复并复验。
4. 写前用自然语言向用户说明文档路径、实体物理源、字段、状态语义与物理关联改动要点；路径用 Markdown 超链接，不贴 Markdown 原文；用户明确确认后再写入；不自动 commit / push。

## 校验与完成判定

- 文档路径为 `docs/DOMAIN/<域>/data/<实体>.md`，每实体一篇同域平铺；frontmatter `type: data` / `title` / `description` 合法，H1/title 为 `{实体名}`。
- 物理源列表、字段格式、状态语义与物理关联格式合法；物理关联只指向同域其他存在的 Data 文档、源字段在 `## 字段` 中声明；无断链、自关联与跨域物理关联。
- `tools.data.list` 与 `tools.context.index({ type: 'data' })` 无 issues 才算完成。

## 边界

- 不写领域本体/聚合边界/实体语义（`domain-docs`）、L1/L2（`project-docs`）、术语（`glossary-docs`）、ADR（`adr-docs`）、流程（`flow-docs`）、其他子目录 `AGENTS.md`（`agent-guide`）；`docs/AGENTS.md` 归 `project-docs`。
