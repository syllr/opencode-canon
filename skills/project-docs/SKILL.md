---
name: project-docs
description: "项目文档体系入口：维护 docs/ 下的业务（L1）、角色（L1）、架构（L2）、数据模型（L2）与对齐；初始化/生成/更新 Markdown 文档、清理旧文档时用。领域模型（DOMAIN）、GLOSSARY 与 ADR 归 domain-modeling，流程（docs/flows/**）归 flow-docs，其他子目录 AGENTS.md 归 agent-guide（docs/AGENTS.md 内容归本 skill）。文档用普通文本文件读写，合法内容文档清单用 `tools.docs.list`；初始化盘点/旧文档清理用当前模式可用的文件枚举；查看文档/计划用项目视图面板与原生 Markdown 预览。"
---

# project-docs — 项目文档体系

## 定位与文档布局

管理 `docs/` 内除领域模型、GLOSSARY、ADR、流程文档、其他子目录 `AGENTS.md` 之外的文档；领域模型、GLOSSARY、ADR 归 `domain-modeling`，流程文档归 `flow-docs`，其他子目录 `AGENTS.md` 归 `agent-guide`（`docs/AGENTS.md` 内容归本 skill）。内容文档是 Markdown，每篇只讲一个主题/概念；一篇逻辑文档一个 `.md`，同类型可以有多篇小文档，不合并成大文档。文档只写**当前态**；决策原因写 ADR（domain-modeling 管），历史归 git。

| 层 / 域 | 文档（Markdown） | 管辖 |
|---|---|---|
| 规范 | `docs/AGENTS.md` | 本 skill（文档布局、归属、Markdown 规则；不要求 `agent-guide` 标记） |
| L1 业务 | `docs/L1/business/*.md`、`docs/L1/roles/<角色>.md` | 本 skill |
| L2 架构 | `docs/L2/architecture/*.md` | 本 skill |
| L2 数据模型 | `docs/L2/<域>/DATA-MODEL.md` | 本 skill |
| 流程（独立分组） | `docs/flows/**/*.md` | `flow-docs` |
| L2 领域模型 | `docs/L2/<域>/DOMAIN.md` | `domain-modeling` |

生成顺序：链内严格 **L1 → L2**，L2 内 **domain → 架构 → 数据模型**；流程独立分组（`docs/flows/**`，面板显示为「流程」）不属于 L1 → L2 链，在 L2 之后生成，可引用 L1/L2 文档，由 `flow-docs` 维护。任何改动先定位代码事实，再沿链向上判定该改哪层。业务事实只能来自用户提供的信息源，不从代码或下层文档推断。

## 通用流程

生成与更新走同一条流程：**先读模板，再扫目标位置判断有无既有产物**，有则更新、无则新建。本 skill 管辖的 4 类模板（business / role / architecture / data-model）在 `skills/project-docs/assets/`；domain / glossary 模板在 `domain-modeling/assets/`，生成时委派 `domain-modeling`；flow 模板在 `flow-docs/assets/`，流程新建/编辑/拆分/对齐时委派 `flow-docs`；不要凭记忆写字段。

- 每篇 Markdown 以 YAML frontmatter 开头：只写 `type` 与 `title`；`type` 为 `business` / `role` / `architecture` / `domain` / `data-model` / `flow` / `glossary` 之一；正文从 `# 标题` 开始。
- 同一类型按主题拆成多篇小文档：例如业务全景、产品能力可各写一篇 `business`；应用架构、数据模型地图可各写一篇 `architecture`；一篇只讲一个主题，不把多个主题塞进大文档。
- 正文用标题分级、表格、列表与 Mermaid 代码块表达；标题层级清晰（面板右侧按 H1–H6 显示可折叠骨架），不写 JSON，不引用 `assets/` 下的 HTML 图资产。
- 先读模板和上游已落盘文档，再读相关代码/配置；代码事实带 `File:Line`，无来源不臆造。
- 不复制其他文档正文；需要关联代码事实时在正文「相关代码」表列出路径（必须存在）。
- 能力、角色、聚合、数据模型增减时同步相关篇目与 Mermaid 图。
- 更新时删除下线内容、重复内容和过期占位；不保留「已废弃 / 已迁移」痕迹。
- 文档内容直接用普通文本文件读写；需要清单时见「文档编辑工具与查看」（合法内容文档用 `tools.docs.list`，初始化盘点/旧文档清理用文件枚举），不自动 commit / push。
- 向用户确认或汇报文档生成、更新、清理时，用自然语言说明文档类型、路径、主题、改动流程与要点，不贴 Markdown 原文；路径用 Markdown 超链接（如 `[docs/L2/architecture/architecture.md](docs/L2/architecture/architecture.md)`），不要用行内代码或纯文本；用户明确确认前不写入。

## 分支：业务 L1

管辖 `docs/L1/business/*.md`（type `business`）与 `docs/L1/roles/*.md`（type `role`）。

- 模板：`assets/business.template.md`、`assets/role.template.md`。
- `business` 承载业务全景与产品能力：业务模块按功能模块用无序列表（只写模块层业务，不写具体业务个案），写参与方与角色、业务主线图（Mermaid）、能力域与能力项（优先级与规划状态用表格列）；首段只说明本文档是什么与覆盖内容，不写不覆盖边界、不写文档位置与导航说明；按主题拆篇。
- `role` 写定位与职责、用户旅程（Mermaid 时序图）与用户故事（无序列表，每条用一句话说清场景与价值：故事标题 + 动作/场景与得到的价值，不写“作为…我想要…以便…”角色套话）；每个系统内角色在 `docs/L1/roles/<角色>.md` 成篇，`business` 的参与方表用相对链接指向该篇，角色增删时同步引用。
- **业务事实只来自用户**：需求文档、访谈、用户明确结论；缺来源就向用户索取，不从代码或下层文档推断。
- 产品能力对应的领域操作与 `domain-modeling` 的域文档双向一致；「待规划」能力不得进入领域模型或架构模块。
- 业务规则写在对应业务域 `docs/L2/<域>/DOMAIN.md` 的聚合「业务规则」中，不在 L1 业务文档中维护。

## 分支：架构 L2

管辖 `docs/L2/architecture/*.md`（type `architecture`）。

- 模板：`assets/architecture.template.md`。
- 读现有文档、各域 `DOMAIN.md` / `DATA-MODEL.md`、流程文档与代码事实。
- 架构主题包括应用架构、业务域地图与数据模型地图，三者均为手写 `architecture` 文档：应用架构覆盖应用划分与基础设施摘要（每个应用按无序列表写代码目录、职责与技术选型，职责与技术选型均可一条或多条；不写开头覆盖范围套话、版本兼容、模块划分、关系表/图、部署说明、相关代码；不写 C4 图与长段协议/实现细节）；业务域地图写业务域清单与域间关系；数据模型地图写数据模型清单、存储选型与数据全景。
- 域间关系按业务域清单顺序写：一对域一个 H3 标题 `### {主动域} → {对方域}`，其下用无序列表逐条写两者之间的每条关系（同一对域可有多条，不合并）；每条写清主语、动作、宾语，说明哪个域对哪个域做了什么或依赖对方提供的什么。
- 按主题拆成多篇小文档；「待规划」能力不增加应用模块或层节点；存储类依赖与各域 `DATA-MODEL.md` 一致。
- **图**：复杂关系图直接用 Mermaid 代码块写在对应 Markdown 中。

## 分支：数据模型 L2

管辖 `docs/L2/<域>/DATA-MODEL.md`（type `data-model`）。

- 模板：`assets/data-model.template.md`。
- 读各域 `DOMAIN.md`（一个聚合一章）、架构文档的存储结论、代码中的 schema / 迁移 / 同步事实。
- 一个聚合对应一个数据模型（1:1）；开头用无序列表总结本域数据模型（模型清单、主要存储载体、边界与不属于本域的数据），不写覆盖范围与文档导航说明；每个模型下直接用无序列表列存储实体（`- {存储介质} `{表 / 文件}`：{用途}（{构建方式}）。`），状态机写在对应模型的 `#### 状态语义`（状态行 + 状态表；仅多个状态机时用 `##### {状态机名}` 区分），无状态机的模型不写该节、不写“无状态机”占位，不写数据资产表、存储实体表、实体关系图与数据流转图；不写逐字段/键模式大表。
- 存储实体可追溯到领域聚合/实体；存储选型理由归架构文档，领域语义归域文档，本分支只写存什么、怎么存。

## 分支：流程（独立分组）

`docs/flows/**/*.md`（type `flow`）独立于 L1 → L2 链，可引用 L1/L2 文档；新建、编辑、拆分/合并子流程与对齐由 `flow-docs` skill 负责（模板在 `flow-docs/assets/flow.template.md`），本 skill 只保留文档布局与归属，遇到流程任务委派 `flow-docs`。

## 分支：领域模型与派生地图

`docs/L2/<域>/DOMAIN.md`、`docs/GLOSSARY.md`、`docs/adr/` 由 `domain-modeling` skill 维护；生成/更新/对齐到领域层时调用该 skill，本 skill 只引用不复制。

业务域地图（`architecture/domain-relations.md`）与数据模型地图（`architecture/data-storage.md`）是手写 `architecture` 文档，不依赖插件派生视图；业务域地图的域间关系由 `analyze-module-relations` 按代码维护，其余内容与数据模型地图更新时以各域 `DOMAIN.md` / `DATA-MODEL.md` 为素材保持一致。

## 对齐与初始化（align 流程）

用户要求生成/初始化文档、检查文档与代码差异、文档与代码对齐、旧文档清理融合时走本流程：

1. 读根 `AGENTS.md` 与 `docs/AGENTS.md`，用当前模式可用的文件枚举盘点 `docs/` 全部 `.md` 的现状（存在 / 缺失 / 空壳 / 旧布局残留）；不要只用 `tools.docs.list`（它跳过 frontmatter 非法或空壳文档）。
2. **生成**（`docs/` 缺失或残缺）：缺口清单交用户确认范围；逐份标注信息源（代码派生 or 用户访谈）；严格按 L1 → L2、L2 内 domain → 架构 → 数据模型、最后流程分组逐份生成：business / role / architecture / data-model 用自身 assets 模板，domain / glossary 调用 `domain-modeling`（用其 assets 模板），flow 调用 `flow-docs`（用其 assets 模板），每份按对应模板生成后再走下一份。
3. **更新/传播**：先定位代码改动落在哪一层，再沿链向上逐层判定「要改 / 不要改」并给依据；要改就按对应分支更新并验证。跨 2 层及以上或任一层存疑时回代码重走整链。
4. **全量对齐**：逐份读文档管辖代码与配置，对照代码事实、模板和上游文档核对；扫出差异写进报告，不自行修复。
5. **旧文档处置**：`docs/` 中不在预期基线的旧产物（旧类型、旧路径、旧 `.json` 内容文档与 `assets/` 图资产），先核对是否仍承载独有事实；能融合则并入对应新类型小文档后删除，否则报告用户确认删除；不静默删除。
6. 收尾：更新 `docs/AGENTS.md` 的布局与归属表，确认内容文档是带合法 frontmatter 的 `.md`，报告改动与验证结果。

## 文档编辑工具与查看

- 合法内容文档清单用 `tools.docs.list`（只返回 frontmatter `type`/`title` 合法的文档，可按 `type` 过滤，返回 path/type/title；工具未在 Code Mode catalog 列出时先在 `execute` 里 `search({ query: 'tools.docs.list' })` 获取签名）；初始化盘点、旧文档处置需要列出全部 `docs/**/*.md`（含空壳、非法 frontmatter、旧布局）时，配合当前模式可用的文件枚举（plain 的 `glob` 或 shell 系统命令；full Code Mode 的 `tools.shell` 中调用系统命令）；`tools.docs.list` 只列合法内容文档；内容读取/修改直接用普通文本文件工具。
- `docs/TECH-DEBT.json` 独立走技术债 schema 与 `tools.debt.*`（见 `debt` skill），不出现在文档内容清单。
- 项目视图面板「文档」页签：左侧列出 `.md` 内容文档；选中后右侧显示 H1–H6 可折叠标题骨架，点击标题打开原生文件页签并定位到该行；需要划词引用时在原生 Markdown 渲染预览里使用原生「引用」/`⇧⌘L`。
- 边界：不写领域模型/GLOSSARY/ADR（`domain-modeling`）、不写流程文档（`flow-docs`）、不写子目录 `AGENTS.md`（`agent-guide`；`docs/AGENTS.md` 归本 skill）、不写部署环境参数与测试流程、不自动提交。
