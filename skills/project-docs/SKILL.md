---
name: project-docs
description: "项目文档体系入口：维护 docs/ 下的业务（L1）、角色（L1）、架构（L2）、Data（实体物理源，DOMAIN 下的 data）与对齐；初始化/生成/更新 Markdown 文档、清理旧文档时用。领域本体（DOMAIN：实体/属性/关系/规则/Action/Function/事件）、GLOSSARY 与 ADR 归 domain-modeling，流程（docs/flows/**）归 flow-docs，其他子目录 AGENTS.md 归 agent-guide（docs/AGENTS.md 内容归本 skill）。文档用普通文本文件读写，合法内容文档清单用 `tools.docs.list`，领域校验用 `tools.domain.list`，架构/决策/流程/领域/物理数据摘要索引用 `tools.context.index`；初始化盘点/旧文档清理用当前模式可用的文件枚举；查看文档/计划用项目视图面板与原生 Markdown 预览。"
---

# project-docs — 项目文档体系

## 定位与文档布局

管理 `docs/` 内除领域本体、GLOSSARY、ADR、流程文档、其他子目录 `AGENTS.md` 之外的文档；领域本体、GLOSSARY、ADR 归 `domain-modeling`，流程文档归 `flow-docs`，其他子目录 `AGENTS.md` 归 `agent-guide`（`docs/AGENTS.md` 内容归本 skill）。内容文档是 Markdown，每篇只讲一个主题/概念；一篇逻辑文档一个 `.md`，同类型可以有多篇小文档，不合并成大文档。文档只写**当前态**；决策原因写 ADR（domain-modeling 管），历史归 git。

| 层 / 域 | 文档（Markdown） | 管辖 |
|---|---|---|
| 规范 | `docs/AGENTS.md` | 本 skill（文档布局、归属、Markdown 规则；不要求 `agent-guide` 标记） |
| L1 业务 | `docs/L1/business/*.md`、`docs/L1/roles/<角色>.md` | 本 skill |
| L2 架构 | `docs/L2/architecture/*.md` | 本 skill |
| DOMAIN 领域本体（独立分组） | `docs/DOMAIN/<域>/DOMAIN.md`（聚合根、只读视图、实体、属性、关系、规则、Action/Function/事件） | `domain-modeling` |
| Data（实体物理源，DOMAIN 下 data） | `docs/DOMAIN/<域>/data/<实体>.md`（每实体一篇，同域平铺） | 本 skill |
| 流程（独立分组） | `docs/flows/**/*.md` | `flow-docs` |
| ADR（独立分组） | `docs/adr/**/*.md` | `domain-modeling` |

生成顺序：链内严格 **L1 → L2**（L2 内 **domain → 架构**）；DOMAIN、FLOW、ADR 为独立分组（面板显示为「DOMAIN」「FLOW」「ADR」），可引用 L1/L2 文档，分别由 `domain-modeling`、`flow-docs`、`domain-modeling` 维护；Data 位于各域 `data/` 下，是实体的物理数据/物理源（一个实体可有很多物理源），由本 skill 维护。任何改动先定位代码事实，再沿链向上判定该改哪层。业务事实只能来自用户提供的信息源，不从代码或下层文档推断。

AI 读取架构、决策、流程、领域与 Data 上下文时，先调用 `tools.context.index` 取精简导航索引（DOMAIN/DATA/ADR/FLOW 标题与 path，同时执行校验并返回 issues）；再按 path 用对应类型 `get` 读取单篇文档（格式非法会抛错），必要时用 `write` 提交完整候选稿（校验不通过抛错且不落盘），需要高频结构化改动时也可用该类型提供的结构化操作。L1/L2 文档仍用普通文本文件读写。

## 通用流程

生成与更新走同一条流程：**先读模板，再扫目标位置判断有无既有产物**，有则更新、无则新建。本 skill 管辖的 4 类模板（business / role / architecture / data）在 `skills/project-docs/assets/`；domain / glossary / ADR 模板在 `domain-modeling/assets/`，生成时委派 `domain-modeling`；flow 模板在 `flow-docs/assets/`，流程新建/编辑/拆分/对齐时委派 `flow-docs`；不要凭记忆写字段。

- 每篇 Markdown 以 YAML frontmatter 开头：`type`、`title` 与 `description`（一句话摘要）必填（ADR 可加 `日期`）；`type` 为 `business` / `role` / `architecture` / `domain` / `data` / `flow` / `glossary` / `adr` 之一；正文从 `# 标题` 开始。
- 同一类型按主题拆成多篇小文档：例如业务全景、产品能力可各写一篇 `business`；应用架构可按主题拆篇 `architecture`；一篇只讲一个主题，不把多个主题塞进大文档。
- L1/L2 只写当前态事实与边界，不复制 ADR 的决策理由、FLOW 的步骤、DATA 的存储实体与 GLOSSARY 的术语。
- 正文用标题分级、表格、列表与 Mermaid 代码块表达；标题层级清晰（面板右侧按 H1–H6 显示可折叠骨架），不写 JSON，不引用 `assets/` 下的 HTML 图资产。
- 先读模板和上游已落盘文档，再读相关代码/配置；代码事实带 `File:Line`，无来源不臆造。
- 不复制其他文档正文；需要关联代码事实时在正文「相关代码」表列出路径（必须存在）。
- 能力、角色、实体、Data 增减时同步相关篇目与 Mermaid 图。
- 更新时删除下线内容、重复内容和过期占位；不保留「已废弃 / 已迁移」痕迹。
- 文档内容优先用类型化工具读写（Data 走 `tools.data.*`，DOMAIN 走 `tools.domain.*`，ADR 走 `tools.adr.*`，FLOW 走 `tools.flow.*`；具体见「文档编辑工具与查看」）；仅当已有文档格式非法（`get` 抛错）时，用底层普通文本 `read`/`edit` 修复并再校验。合法内容文档清单用 `tools.docs.list`，初始化盘点/旧文档清理用文件枚举；不自动 commit / push。
- 向用户确认或汇报文档生成、更新、清理时，用自然语言说明文档类型、路径、主题、改动流程与要点，不贴 Markdown 原文；路径用 Markdown 超链接（如 `[docs/L2/architecture/architecture.md](docs/L2/architecture/architecture.md)`），不要用行内代码或纯文本；用户明确确认前不写入。

## 分支：业务 L1

管辖 `docs/L1/business/*.md`（type `business`）与 `docs/L1/roles/*.md`（type `role`）。

- 模板：`assets/business.template.md`、`assets/role.template.md`。
- `business` 承载业务全景与产品能力：业务模块按功能模块用无序列表（只写模块层业务，不写具体业务个案），写参与方与角色、业务主线图（Mermaid）、能力域与能力项（优先级与规划状态用表格列）；首段只说明本文档是什么与覆盖内容，不写不覆盖边界、不写文档位置与导航说明；按主题拆篇。
- `role` 写定位与职责、用户旅程（Mermaid 时序图）与用户故事（无序列表，每条用一句话说清场景与价值：故事标题 + 动作/场景与得到的价值，不写“作为…我想要…以便…”角色套话）；每个系统内角色在 `docs/L1/roles/<角色>.md` 成篇，`business` 的参与方表用相对链接指向该篇，角色增删时同步引用。
- **业务事实只来自用户**：需求文档、访谈、用户明确结论；缺来源就向用户索取，不从代码或下层文档推断。
- 产品能力对应的领域操作与 `domain-modeling` 的域文档双向一致；「待规划」能力不得进入领域模型或架构模块。
- 业务规则写在对应业务域 `docs/DOMAIN/<域>/DOMAIN.md` 的实体「规则」中，不在 L1 业务文档中维护。

## 分支：架构 L2

管辖 `docs/L2/architecture/*.md`（type `architecture`）。

- 模板：`assets/architecture.template.md`。
- 读现有文档、各域 `DOMAIN.md`、`docs/DOMAIN/<域>/data/**`、流程文档与代码事实。
- 架构主题为应用架构（手写 `architecture` 文档）：覆盖应用划分与基础设施摘要（每个应用按无序列表写代码目录、职责与技术选型，职责与技术选型均可一条或多条；不写开头覆盖范围套话、版本兼容、模块划分、关系表/图、部署说明、相关代码；不写 C4 图与长段协议/实现细节）。跨域关系写在实体 `#### 关系` / `#### 事件`（无实体关系的跨域依赖写 `## 边界说明`），不在架构文档维护业务域地图；Data 由实体 `物理源：` 链接承载，不写数据模型地图、数据模型清单、数据全景与单独存储选型文档。
- 按主题拆成多篇小文档；「待规划」能力不增加应用模块或层节点；存储类依赖与 `docs/DOMAIN/<域>/data/**` 一致；只写选型结果与当前态事实，决策理由归 ADR。
- **图**：复杂关系图直接用 Mermaid 代码块写在对应 Markdown 中。

## 分支：Data（实体的物理源，DOMAIN 下的 data）

管辖 `docs/DOMAIN/<域>/data/<实体>.md`（type `data`，仍叫 Data）；每个实体一篇、同域平铺，不再有域汇总文档或模型目录嵌套。Data 不是业务实体本体，而是实体下的物理数据/物理源：一个实体可在同一篇 Data 里列多个物理源。

- 模板：`assets/data.template.md`。
- 读各域 `DOMAIN.md`（实体、属性、关系与职责）、架构文档的存储结论、代码中的 schema / 迁移 / 同步事实。
- 每篇只讲一个实体的物理数据：frontmatter `title` 与正文 H1 都是 `{实体名}`；一句话范围与主要存储写进 `description`，正文直接从 `## 物理源` 开始，不写域标题、`## 数据模型` 包装或模型清单总结段。
- `## 物理源` 用无序列表列出该实体的多个物理源（`- {存储介质} `{表 / 文件}`：{用途}（{构建方式}）。`）；状态机写 `## 状态语义`（状态行 + 状态表；仅多个状态机时用 `### {状态机名}` 区分），无状态机的实体不写该节、不写“无状态机”占位，不写数据资产表、存储实体表、实体关系图与数据流转图；不写逐字段/键模式大表。
- `## 字段` 写物理字段清单：每行严格 ``- `字段名`（类型，必填|可选）：说明``，字段事实来自代码/schema，不臆造；多物理源可在说明中注明来源；没有可证实字段可省略本节；`## 物理关联` 中出现的源字段名必须在 `## 字段` 中列出。
- 物理源关联用 `## 物理关联` 的相对链接表达，类型固定 `归属 / 引用 / 派生`：每行 `- {归属|引用|派生} → 字段 `{字段名}` → [{目标实体}](相对链接)：{说明}`；只能指向同域其他 `{实体}.md`（不能指向自身），跨域字段引用不写进 Data 物理关联（跨域关系写 DOMAIN 实体 `#### 关系` / `#### 事件`）；关系事实来自代码/schema，不臆造。归属表示从属/租户隔离/组成，引用表示使用、记录或绑定独立目标，派生表示由目标实时推导的只读结果。用 `tools.context.index` / `tools.data.list` 校验 Data 索引、字段格式、物理关联边与断链；读写单篇用 `tools.data.get` / `tools.data.write`（格式非法会抛错，`write` 校验失败不落盘）；需要时可用 `tools.data.add_field` / `add_relation` / `rename` 等结构化操作。
- 运行时实例（Instance）不写进 Data 文档；实例由物理源承载，实体侧用 `实例标识` 声明业务键。共享 Data 文档按实体拆成每实体一篇。
- 存储实体可追溯到领域实体/属性；存储选型理由归 ADR，当前选型事实归架构文档基础设施，领域语义归实体 `DOMAIN.md`，本分支只写物理源、状态语义与物理关联。

## 分支：流程（独立分组）

`docs/flows/**/*.md`（type `flow`）独立于 L1 → L2 链，可引用 L1/L2 文档；新建、编辑、拆分/合并子流程与对齐由 `flow-docs` skill 负责（模板在 `flow-docs/assets/flow.template.md`），本 skill 只保留文档布局与归属，遇到流程任务委派 `flow-docs`。

## 分支：领域本体

`docs/DOMAIN/<域>/DOMAIN.md`、`docs/GLOSSARY.md`、`docs/adr/` 由 `domain-modeling` skill 维护；生成/更新/对齐到领域本体时调用该 skill，本 skill 只引用不复制。跨域关系写在实体 `#### 关系` / `#### 事件`（无实体关系的跨域依赖写 `## 边界说明`），不单独维护业务域地图；Data 不写地图，由 `docs/DOMAIN/<域>/data/**` 承载。实体/Data 的结构性改动优先用 `tools.domain.*` / `tools.data.*` 的结构化操作与 `write`（校验失败抛错不落盘），并先用 `tools.context.index` 查看 issues；已有非法文档才用底层文本工具修复并复验。

## 对齐与初始化（align 流程）

用户要求生成/初始化文档、检查文档与代码差异、文档与代码对齐、旧文档清理融合时走本流程：

1. 读根 `AGENTS.md` 与 `docs/AGENTS.md`，用当前模式可用的文件枚举盘点 `docs/` 全部 `.md` 的现状（存在 / 缺失 / 空壳 / 旧布局残留）；不要只用 `tools.docs.list`（它跳过 frontmatter 非法或空壳文档）。
2. **生成**（`docs/` 缺失或残缺）：缺口清单交用户确认范围；逐份标注信息源（代码派生 or 用户访谈）；按 L1 → DOMAIN（实体的本体与 Data 物理源）→ L2 架构 → 独立分组（FLOW / ADR）逐份生成：business / role / architecture / data 用自身 assets 模板，domain / glossary / ADR 调用 `domain-modeling`（用其 assets 模板），flow 调用 `flow-docs`（用其 assets 模板），每份按对应模板生成后再走下一份。
3. **更新/传播**：先定位代码改动落在哪一层，再沿链向上逐层判定「要改 / 不要改」并给依据；要改就按对应分支更新并验证。跨 2 层及以上或任一层存疑时回代码重走整链。
4. **全量对齐**：逐份读文档管辖代码与配置，对照代码事实、模板和上游文档核对；扫出差异写进报告，不自行修复。
5. **旧文档处置**：`docs/` 中不在预期基线的旧产物（旧类型、旧路径、旧 `.json` 内容文档与 `assets/` 图资产），先核对是否仍承载独有事实；能融合则并入对应新类型小文档后删除，否则报告用户确认删除；不静默删除。
6. 收尾：更新 `docs/AGENTS.md` 的布局与归属表，确认内容文档是带合法 frontmatter 的 `.md`，报告改动与验证结果。

## 文档编辑工具与查看

- 合法内容文档清单用 `tools.docs.list`（只返回 frontmatter `type`/`title`/`description` 合法的文档，可按 `type` 过滤，以 Markdown 清单返回 type/title/path；工具未在 Code Mode catalog 列出时先在 `execute` 里 `search({ query: 'tools.docs.list' })` 获取签名）；初始化盘点、旧文档处置需要列出全部 `docs/**/*.md`（含空壳、非法 frontmatter、旧布局）时，配合当前模式可用的文件枚举（plain 的 `glob` 或 shell 系统命令；full Code Mode 的 `tools.shell` 中调用系统命令）；`tools.docs.list` 只列合法内容文档；DOMAIN/DATA/ADR/FLOW 用对应类型化 `list`/`get`/`write` 与结构化操作读写校验，L1/L2 等其他内容文档用普通文本文件工具读写。
- 索引统一用 `tools.context.index`（未列出时先 `search({ query: 'tools.context.index' })`）：返回 DOMAIN/DATA/ADR/FLOW 精简导航索引（标题 + path，FLOW 保留层级）与结构校验 issues；每次执行同时校验全仓。先看索引定位，再用对应类型的 `get` 读取单篇（格式非法抛错，需用底层文本工具修复后再用 `write` 或结构化操作提交并复验）。
- 类型化工具：`tools.data.{list,get,write}`（Data 字段/物理关联校验）、`tools.domain.{list,get,write}`（DOMAIN 本体校验）、`tools.adr.{list,get,write}`、`tools.flow.{list,get,write}`；`write` 接收完整候选 Markdown，写入前校验工作区，不合法抛错且不落盘，通过后原子写回。工具列表还提供结构化操作（如 `add_field`/`add_relation`/`add_entity`/`rename`/`create`/`move`/`create_subflow`），按需使用；日常读写走 `get`/`write`。
- `docs/TECH-DEBT.json` 独立走技术债 schema 与 `tools.debt.*`（见 `debt` skill），不出现在文档内容清单。
- 项目视图面板「文档」页签：左侧列出 `.md` 内容文档；选中 DOMAIN 文档右侧显示实体拓扑图（统一圆角方形图标节点，用内部 SVG 图标+颜色区分域/聚合根/只读视图/内部实体/Action/Function/事件，名称在节点下方截断、悬停详情卡显示全名与所属域并可点「引用」；只读视图收进域内「只读视图」分组，聚合根直接挂在域容器；当前域主色容器+主色光晕，1 跳邻域统一灰色容器并在外圈默认只露出被当前域跨域关系指向的具体聚合根/只读视图，跨域连线精确连到具体实体，点击邻域域节点原位展开/收起该域全部聚合根与只读视图；容器套容器：域 → 聚合根/只读视图 → 内部实体 / Action·Function·事件分组 → Action/事件容器 → 叶子，折叠态紧凑节点、展开态嵌套容器，内部行列换行布局、比例内边距/间距与域容器最小间距避让；Action 与事件本身也是容器，展开显示关联叶子（Action 产生的事件 / 事件触发的 Action），嵌套叶子固定终端、不可再展开或生成关系，Function 不参与事件关联；聚合根展开内部实体与 Action/Function/事件，只读视图展开 Function；展开/收起 200ms 动态过渡（连线同步生长），展开/收起保持当前缩放并居中目标容器；容器标题标签点击折叠/展开，分组折叠保留紧凑标题条；拖拽子容器优先，命中节点图标拖对应容器、命中容器空白/标题拖最深层容器，容器带全部后代移动、叶子单独移动并限制在直接父容器内边距内；详情仅 hover 展示、点击不锁定；支持关系筛选、小地图与引用；左侧栏含节点类型图例（纯图例）、跨域关系筛选与领域/聚合根/只读视图/内部实体数据列表显隐开关——默认全显示，当前域固定不可隐藏，隐藏域/聚合根/内部实体连同其子树与相关连线隐藏，父域或父聚合根隐藏时子项置灰禁用，节点类型计数随实际显示更新），选中 Data 文档右侧显示 ER 拓扑图（只展示当前域与同域物理关联，无域筛选；统一尺寸圆角方形图标节点按实体角色区分聚合根/内部实体/只读视图，字段用字段图标；默认展示当前域全部数据文档，当前文档固定在画布中心并高亮，其他文档环绕布局且不重复出现；Data 实体为容器，中心根节点容器展开、字段分组默认折叠，其他文档默认紧凑节点，点击节点/容器标题展开或收起容器与字段；容器标题标签点击折叠/展开；物理关联边从源字段节点连到目标 Data 节点；左侧单页无页签，含数据文档显隐行（当前文档固定显示，其余默认显示可隐藏/显示）、关系字段多选筛选与清空、显示设置章节；悬停详情卡带「引用」按钮，详情仅 hover 展示、点击不锁定），其他文档右侧显示 H1–H6 可折叠标题骨架，点击标题打开原生文件页签并定位到该行；需要划词引用时在原生 Markdown 渲染预览里使用原生「引用」/`⇧⌘L`。
- 边界：不写领域本体/GLOSSARY/ADR（`domain-modeling`）、不写流程文档（`flow-docs`）、不写子目录 `AGENTS.md`（`agent-guide`；`docs/AGENTS.md` 归本 skill）、不写部署环境参数与测试流程、不自动提交。
