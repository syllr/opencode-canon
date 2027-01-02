# opencode-canon

OpenCode 项目工程化脚手架插件：Markdown 文档体系、工程规则强度、Plan 预览、技术债清单、插件原生工具与桌面项目视图面板。

## 功能

### 服务端（skills / commands / tools / hooks）

- 内置 skills（仅项目启用时注册）：
  - `project-docs`：文档体系入口，维护 `docs/AGENTS.md`、`docs/L1` 业务与角色、`docs/L2` 架构与文档对齐/初始化/清理；business / role / architecture / docs-agents 模板在 `skills/project-docs/assets/`，领域本体、Data、术语、ADR、流程新建/编辑分别委派 `domain-docs`、`data-docs`、`glossary-docs`、`adr-docs`、`flow-docs`。所有内容文档 frontmatter 必填 `type` / `title` / `description`（一句话摘要）；L1/L2 只写当前态事实，不复制 ADR 决策理由、FLOW 步骤与 Data 物理源。
  - `domain-docs`：维护 `docs/DOMAIN/<域>/DOMAIN.md`（type `domain`）；模板在 `skills/domain-docs/assets/domain.template.md`；领域是边界与分组，`## 聚合根` 显式列聚合根与内部实体、`## 只读视图` 单列只读实体、`## 实体` 平铺实体（`实体类型`、`实例标识`、`物理源：[{实体名}](data/{实体}.md)`、`属性`（Property）、`关系`（命名 Link + 基数）、`规则`、`Action`（写操作，行内 `产生「事件名」` 绑定本实体事件）、`Function`（无状态无副作用读/算，不产生事件也不被事件触发）与 `事件`（不写领域事件，行内可 `触发 Action「Action名」`，仅同实体））；聚合根对聚合外暴露实例标识/Action/Function，内部实体 Action/Function 只对内由聚合根编排，只读视图不参与聚合、无 Action/事件；跨域关系写实体 `#### 关系` / `#### 事件`，无实体关系的跨域依赖写 `## 边界说明`，不再手写 `## 领域关系`；修改前后用 `tools.context.index` 与 `tools.domain.*` 查看领域实体解析、引用与结构问题（`get`/`write` 遇格式非法抛错，`write` 校验失败不落盘），高频改动可按需用结构化操作（`add_entity` / `add_relation` / `rename_entity`）。
  - `data-docs`：维护 `docs/DOMAIN/<域>/data/<实体>.md`（Data，实体物理源，type `data`）；模板在 `skills/data-docs/assets/data.template.md`；按每实体一篇、同域平铺，H1/title 为 `{实体名}`；一篇内可列多个物理源（`## 物理源`）、`## 字段`（``- `字段名`（类型，必填|可选）：说明``）、状态语义与 `## 物理关联`（`归属 / 引用 / 派生 → 字段 xxx → [同域目标实体](相对链接)：说明`，只能指向同域 Data，跨域关系归 DOMAIN 实体关系）；运行时实例不写进模型文档，由实体 `实例标识` 与物理源承载；修改前后用 `tools.context.index` 与 `tools.data.list` / `get` / `write` 校验，高频改动可按需用结构化操作 `add_field` / `add_relation` / `rename`。
  - `glossary-docs`：维护项目级统一术语表 `docs/GLOSSARY.md`（type `glossary`，扁平 KV）；模板在 `skills/glossary-docs/assets/glossary.template.md`；`### 术语` + 必填 `别名 / 禁止混用`、`含义`，可选 `关联领域`：`全部` / 具体 `docs/DOMAIN/<域>` key 列表（不写等价全部领域，不按“跨域/单域”拆文件），以及可选 `UI`（AI 只判断是否 UI / 交互类术语并写空 `- UI：`，不负责截图；图片路径由预览上传后自动写入）；编辑按一概念一条目、同名异义按域拆分、同义异名合并保留别名、`关联领域` 表归属而非出现位置、`全部` 仅用于真正全局概念等原则（工具只做结构校验，语义由 skill 原则判断）；读写用 `tools.glossary.get` / `write`（整篇候选稿校验后原子写回，非法格式抛错不落盘）。
  - `adr-docs`：维护 `docs/adr/**`（type `adr`）架构决策树；模板在 `skills/adr-docs/assets/adr.template.md`；按 `docs/adr/<slug>/<slug>.md` + `children/<子slug>/<子slug>.md` 父子目录组织，frontmatter `type: adr` + `title` + `description`，父决策列子决策、子决策不反向链接父决策，slug 唯一，无编号/状态/历史；当前决策过时做全局 GC；修改前后用 `tools.context.index` 与 `tools.adr.list` / `get` / `write` 校验，高频改动可按需用结构化操作 `create` / `move` / `rename`。
  - `flow-docs`：维护 `docs/flows/**` 流程文档（面板显示为「FLOW」，type `flow`）；模板在 `skills/flow-docs/assets/flow.template.md`；流程按 `<流程名>/<流程名>.md` + `children/` 递归，主流程用 `flowchart TD`、子流程用 participant 只取自 `docs/L2/architecture/architecture.md`「应用划分」/「基础设施」的小型时序图（缺失先修架构文档），父流程用 `子流程：[短标题](./children/.../...)` 单向引用，流程树按父流程引用步骤编号排序显示；修改前后用 `tools.context.index` 与 `tools.flow.list` / `get` / `write` 查看流程树、引用与结构问题（`get`/`write` 遇格式非法抛错，`write` 校验失败不落盘），高频改动可按需用结构化操作 `create_subflow` / `move` / `rename`。
  - `agent-guide`：维护子目录 `AGENTS.md`（`docs/AGENTS.md` 归 `project-docs`，不要求其标记），附通用 `check-agents.mjs`（必检目录参数化，跳过嵌套 Git 仓库/子模块）。
  - `grilling` / `grill-me` / `grill-with-docs`：分轮追问方法、手动追问入口与「追问 + 术语/ADR 落盘」组合（上游 mattpocock/skills，MIT，已蒸馏）。
  - `plan-add` / `plan-edit` / `plan-manage` / `plan-tidy`：管理全局 `~/.opencode/plan/` Markdown 计划（按 `project` 归属当前项目）；通过 `tools.plan.list` / `read` / `write` / `remove` 读写与删除；frontmatter 保留 `template: opencode-canon/plan` 与 `project`；写入前先用自然语言说明计划的归属、文件名、章节/任务流程与改动要点（不贴 Markdown 原文），等待用户明确确认后再写入。
  - `review` / `audit` / `debt`：只读/固定格式中文 skill——`review` 审查指定改动/文件或描述范围（默认当前改动）、`audit` 全仓审计（固定分组 + 四段式报告，不写单测）、`debt` 查看/记录/清理 `docs/TECH-DEBT.json` 技术债清单。
  - `code-clean`：配置或运行项目自己的 lint/formatter/typecheck 规则；识别语言与已有质量配置后优先复用项目命令，缺配置时先给最小方案、经用户确认后才写配置（语言细则在 `skills/code-clean/references/` 的 Go/Java/Python/JS+TS）；不自动安装依赖、不替换已有工具。
- 项目宪法写入：项目启用时（`/canon <模式>`、面板启用、插件加载发现已启用）由插件把通用项目宪法模板（文档体系、跨目录通用规范、阶段与兼容性，不含项目专属目录）写入/刷新项目根 `AGENTS.md` 的受管区块 `<!-- opencode-canon:begin -->` … `<!-- opencode-canon:end -->`；只替换受管区块，块外项目内容与目录架构原样保留；`/canon off` 不删除项目宪法。
- 项目开关与规则强度都持久化在 OpenCode 插件 Store（服务端 `ctx.storage`，key `project/<rootPath>`，值 `{ enabled, mode }`）：每个项目一份，`enabled: true` 才启用；关闭后不加载 skills、不注册插件工具、不注入规则。GUI 面板通过插件 RPC（`getState` / `setEnabled` / `setMode`）读写状态；删除文档后通过 RPC `notifyDocCleanup` 让服务端注入清理提示并唤醒 AI（`ctx.session.synthetic(..., resume: true)`）。
- 插件原生文档清单工具（`ctx.tool.transform` 注册，命名空间 `docs`，仅项目启用时存在；唯一工具 `codemode: true`，不 pin；配合 `project-docs` skill 先 `search` 再调用）：
  - `tools.docs.list`：以 Markdown 清单（每条 `[type] 标题（path）`）列出 `docs/**/*.md` 中 frontmatter `type`/`title`/`description` 合法的内容文档，可按 `type` 过滤；`docs` 命名空间仅提供清单；DOMAIN/DATA/ADR/FLOW 走各自类型化 `get`/`write` 与结构化工具，GLOSSARY 走 `tools.glossary.get` / `write`，其余文档（L1/L2 等）与修复已有非法文档时仍用普通文本文件工具读写。
- 插件原生计划工具（`ctx.tool.transform` 注册，命名空间 `plan`，仅项目启用时存在；4 个工具全部 `codemode: true`，不 pin；配合 `plan-*` skills 先 `search` 再调用；只操作当前项目归属的 `~/.opencode/plan` Markdown 计划）：
  - `tools.plan.list`：以 Markdown 清单列出当前工作区的计划（标题、path、任务进度、修改时间、大小），不列其他项目；
  - `tools.plan.read`：读取计划原文；
  - `tools.plan.write`：创建/替换计划，校验 frontmatter `template: opencode-canon/plan` 与 `project`；
  - `tools.plan.remove`：校验 frontmatter `project` 归属当前工作区后删除计划。
- 插件原生技术债工具（`ctx.tool.transform` 注册，命名空间 `debt`，仅项目启用时存在；4 个工具全部 `codemode: true`，不 pin；配合 `debt` skill 先 `search` 再调用；操作 `docs/TECH-DEBT.json`，写前按技术债 schema 校验）：
  - `tools.debt.list`：以 Markdown 清单读取 `docs/TECH-DEBT.json` 条目与校验问题；文件不存在时返回空清单；
  - `tools.debt.add`：新增一条技术债（必填 `kind`/`severity`/`title`/`defect`/`consequence`，可选 `id`/`reason`/`trigger`/`plan`/`codeRefs`；未传 `id` 自动生成 `debt-N`）；
  - `tools.debt.update`：按 `id` 修改条目字段（不允许改 `id`）；
  - `tools.debt.remove`：按 `id` 删除条目。
- 插件原生类型化文档工具（`ctx.tool.transform` 注册，命名空间 `domain` / `data` / `adr` / `flow` / `glossary`，仅项目启用时存在；`codemode: true`，不 pin；配合对应 skill 先 `search` 再调用；解析与校验统一复用 `src/doc-indexes.js` 与 `gui/*-graph.js` / `gui/flow-tree.js` / `gui/glossary.js`）：
  - `domain` / `data` / `adr` / `flow` 命名空间提供 `list`（Markdown 清单 / 概要 + issues）、`get`（直接返回整篇 Markdown 纯文本，现有文档格式非法时抛错）、`write`（接收完整 Markdown 候选稿，写入前校验现有文档、候选稿与当前工作区跨文档引用；现有文档或候选稿不合法抛错且不落盘，通过后原子写回，成功后返回纯文本确认）；`list` 与 `context.index` 不抛错只返回 issues。已有非法文档的修复走底层文本工具，修好后再用 `write` / 结构化操作并复验。
  - `tools.glossary.get({ term? })`：读取 `docs/GLOSSARY.md`；不传 `term` 返回整篇原文 Markdown，传 `term`（术语名 / KV key）只返回该术语 Markdown 章节；文档格式非法或术语不存在时抛错。不提供 `list`（无参 `get` 已返回全部）。
  - `tools.glossary.write({ content })`：接收整篇 `docs/GLOSSARY.md` 候选 Markdown，写入前校验 frontmatter、`## 术语` / `### 术语` 结构、术语重名、必填 `别名 / 禁止混用` / `含义`、可选 `关联领域` 的领域 key 引用与可选 `UI` 字段（路径位于 `docs/assets/ui/glossary/`、扩展名 png/jpg/jpeg/webp、图片存在，空值表示 UI 术语尚无截图）；现有文档或候选稿不合法抛错且不落盘，通过后原子写回，返回纯文本确认。
  - `tools.domain.{list,get,write}`：`list` 返回 Markdown 概要（领域标题/path、聚合根/实体/只读视图名、跨域关系与结构问题；实体属性/Action/Function/事件明细用 `get`）；结构化操作 `add_entity`（新增实体并挂聚合根/只读视图清单）、`add_relation`（追加实体关系）、`rename_entity`（重命名实体并更新同域/跨域链接）。
  - `tools.data.{list,get,write}`：`list` 返回 Markdown 清单（DATA 文档按域分组、描述、同域物理关联与结构问题）；结构化操作 `add_field`、`add_relation`、`rename`（重命名 slug/标题并更新 DOMAIN/DATA 链接）。
  - `tools.adr.{list,get,write}`：`list` 返回 Markdown 决策树、引用与结构问题；结构化操作 `create`（新建 ADR 并挂到父决策）、`move` / `rename`（移动父决策或重命名 slug，递归移动子决策并更新链接）。
  - `tools.flow.{list,get,write}`：`list` 返回 Markdown 流程树、子流程引用与结构问题；结构化操作 `create_subflow`（在父流程指定步骤下新建子流程并插入引用）、`move` / `rename`（移动父流程或重命名 slug，递归移动子流程并更新链接）。
- 插件原生上下文索引工具（`ctx.tool.transform` 注册，命名空间 `context`，仅项目启用时存在；`tools.context.index`，`codemode: { pinned: true }`（常驻 Code Mode catalog，模型每次请求直接看到路径/签名/描述））：
  - `tools.context.index({ type? })`：`type` 可选 `all` / `glossary` / `domain` / `adr` / `flow` / `data`（不传 = `all`）；每次扫描 `docs/GLOSSARY.md`、`docs/DOMAIN/**`、`docs/adr/**`、`docs/flows/**` 并执行全仓校验。按 `type` 只返回对应类型的纯 Markdown 摘要索引（`# GLOSSARY`（每条 `- 术语（关联领域）`）/ `# DOMAIN` / `# ADR` / `# FLOW` / `# DATA`；每条只含摘要标题与 path 或术语与关联领域，FLOW 保留父子缩进，DATA 按域分节；不返回含义、description、跨域关系或物理关联明细，需要详情用对应类型 `get` 或 `tools.glossary.get`）与全仓结构校验 issues（含 GLOSSARY 格式/未知领域、Data 字段格式、物理关联字段存在性、断链、自关联与跨域物理关联校验）；正常无 issues 时输出不含 `# ISSUES`。
- `/canon none|lean|grill`：启用本项目并切换规则强度；`/canon off`：关闭本项目；`/canon` 报告当前状态。规则强度与开关一起持久化在当前项目的 OpenCode Store 记录（`{ enabled, mode }`），默认 `none`。
  - `none`（无）：不注入 Ponytail / Grill 规则，仅注入按当前模式生成的基础工具路由（plain 模式顶层内置 `read`/`grep`/`glob`/`edit`/`write`/`patch`；full Code Mode 使用 `execute` 内的 `tools.*` 与 `tools.shell` 搜索，遵循 OpenCode 官方隐藏 `glob`/`grep` 的行为；路由含 `tools.context.index` 上下文索引入口）及按 `PATH` 动态检测到的可选 CLI 提示；skills、docs/plan/debt/domain/data/adr/flow/glossary/context 工具与项目视图面板照常可用，按需加载 skill。
  - `lean`（精简）：注入 Ponytail 核心规则——懒资深工程师、最小完整改动、先读调用方、安全红线、Bug fix 三态格式、技术债写入 `docs/TECH-DEBT.json` 清单。
  - `grill`（确认）：在 `lean` 基础上追加 Grill gate——每轮必须先对齐方案并等用户最新消息明确确认后才能动手；契约对齐并入 gate；提问/顾虑/部分同意/追加要求都会使旧确认失效；AI 不得自行切换档位。
  - 显式 skill 优先：任何档位下用户显式调用 `grilling` / `grill-me` / `grill-with-docs` 时，本次任务按分轮追问执行（确认前不改文件），不改变持久档位。

### 桌面 GUI（`./gui-experimental`，OpenCode Desktop 2.7+）

- 侧栏「项目视图」面板（`+` 菜单 / 命令面板「项目视图：打开面板」/ `/docs [路径或标题]`）：
  - 关闭的项目只显示「工程脚手架已关闭」+ 单个「启用」按钮；启用后工具栏有「规则 · 无 / 精简 / 确认」菜单，可切换 `none / lean / grill` 或「关闭工程脚手架」。
  - 统一布局：左侧列表 + 右侧详情；每行右侧有「打开」按钮（固定宽度，不随标题裁剪），打开原生文件 tab。页签为文档 / 计划 / 资料 / 技术债。
  - **文档**：读取当前项目 `docs/**/*.md` 内容文档（frontmatter `type` 为 8 类之一且 `title`、`description` 非空；`docs/AGENTS.md` 与 `docs/L2/assets/` 不进入列表）。
    - 左侧为 `docs/` 文件树：顶部有 `类型 [全部 (N) ▾]` 紧凑下拉（原生 `Menu.OpenAsync`，选项按 `doc-schema` 类型顺序列当前项目实际存在的类型与数量）；按真实目录层级展示文件夹与文档（默认展开，文件夹可收起/展开，工具栏最左的侧栏图标可整体折叠/展开左侧列表，拖动分隔条可调宽；顶层目录按 `L1/` → `DOMAIN/`（`docs/DOMAIN`）→ `FLOW/`（`docs/flows`）→ `ADR/`（`docs/adr`）→ `L2/` → 其他目录名称排序，`docs/DOMAIN`、`docs/flows`、`docs/adr` 分组分别显示为「DOMAIN/」「FLOW/」「ADR/」）；`FLOW/` 分组内按流程目录树展示流程文档（隐藏 `children/` 与流程目录中间层），根流程按目录路径排序，子流程按父流程正文 `子流程：` 引用的步骤编号（如 `1.1`、`1.2`）排序并以「编号 + 短标题」显示（未引用时按路径/标题兜底），支持任意多层父子折叠；其他文件节点显示标题与类型并可「打开」原生文件 tab；筛掉当前选中文档时清空选中。
    - 选中非 domain/data/glossary 内容文档右侧显示该 Markdown 的 H1–H6 完整标题树：按层级缩进、可展开/收起（刷新后保留折叠状态）；点击标题进入原生文件 tab 的源码/文本视角并定位到该标题行（带 `startLine` 走 `Workspace.OpenFile`）；左侧「打开」按钮进入原生 Markdown 渲染预览（走 `Layout.OpenPanel("file:main", { instance })`，不强制源码模式）；用 `StoredPanels` 查询文件页签是否存在并记录本插件最近一次打开模式，连续从「打开」进入不会重建，只有该页签上次处于源码模式时才先 `Layout.ClosePanel` 再重开同一页签复位为预览；需要划词引用时在预览里使用原生「引用」/`⇧⌘L`。未选中时显示提示空态。
    - 选中 `type: domain`（DOMAIN）文档时右侧改为实体拓扑图（`Embeds` 内嵌自包含 HTML，不联网、不用 CDN，复用 Cosmos Graph 曲线边与点交互）：所有节点统一为圆角方形图标节点（按缩放整体等比缩放），仅用内部 SVG 图标与颜色区分域 / 聚合根 / 只读视图 / 内部实体 / Action / Function / 事件；名称在节点下方单行截断，悬停详情卡显示全名、所属域与完整信息（仅 hover 展示、点击不锁定；卡片可交互并带「引用」按钮）。当前域使用主色容器与主色光晕，1 跳邻域统一灰色容器并在外圈只露出被当前域跨域关系指向的具体聚合根/只读视图，跨域连线精确连到具体实体，点击邻域域节点原位展开/收起该域全部聚合根与只读视图；成员连线继承域色并增强可见度。只读视图统一收进域内「只读视图」分组容器，聚合根保持直接挂在域容器。容器套容器：域容器 → 聚合根/只读视图容器 → 内部实体容器 / Action·Function·事件分组容器 → Action/事件容器 → 叶子（折叠态紧凑节点、展开态嵌套容器），内部按行列换行排布；Action 与事件本身也是容器，点击展开显示其关联叶子（Action 产生的事件 / 事件触发的 Action），嵌套叶子固定为终端（无展开角标、不可继续展开或生成关系），Function 不参与事件关联，Action/事件关系只用嵌套容器表达、不画跨分组连线，容器大小由内容加按节点尺寸比例的内边距/间距计算（左右 0.6×、顶部 0.7×、底部 1.2×、间距 0.8×，随缩放等比缩放），域容器之间按同一间距避让，布局预留、渲染与拖拽边界共用同一公式。每个容器标题标签可点击折叠/展开：分组折叠后保留紧凑标题条（如 `Action · 8`），标题单击切换、按住拖动仍拖容器。展开/收起采用 200ms 动态过渡（新节点从父节点向外展开、成员连线同步生长，其余节点/关系线/容器平滑跟随），展开/收起保持当前缩放并将对应容器居中，不触发全图适应；拖拽子容器优先：命中节点图标拖对应容器，命中容器空白/标题区拖最深层容器，容器连同全部后代整体移动、叶子单独移动，均限制在直接父容器内边距内。DOM 层 `pointer-events:none`，节点悬停、点击、缩放走 Cosmos 点机制，可拖动模式下支持拖拽节点与画布；容器空白/标题区由自定义命中层识别；点击「引用」按钮通过 `domain-quote` 把节点/关系摘要附加到输入框（`Composer.AttachQuote`，`source` 指向 `DOMAIN.md#<实体/节点路径>`）；支持跨域关系筛选、小地图、节点标签/小地图显示设置；画布左上为「适应画布」与「可拖动 / 不可拖动」模式切换（默认不可拖动，只锁定节点与容器，画布仍可平移缩放）；无顶部搜索框与标题栏，收起侧栏后画布左上工具栏提供展开按钮；左侧栏含节点类型图例（纯图例）、跨域关系筛选、领域 / 聚合根 / 只读视图 / 内部实体数据列表与显隐开关（默认全显示；当前域固定不可隐藏；隐藏域/聚合根/内部实体连同其子树与相关连线隐藏；父域或父聚合根隐藏时子项置灰禁用；节点类型计数随画布实际显示更新）。
    - 选中 `type: data`（Data）文档时右侧改为 UnifiedModel 风格 ER 拓扑图（`Embeds` 内嵌自包含 HTML，内联 vendored `@cosmos.gl/graph@2.6.4`（MIT，`gui/vendor/cosmos-graph-source.js`），Cosmos 渲染曲线边、点交互与缩放/拖拽，DOM 渲染容器、统一尺寸圆角方形图标节点与下方标签，不联网、不用 CDN）：只展示当前 Data 文档所属域内的数据文档与同域物理关联（无跨域节点/连线与域筛选）；节点大小统一，仅用内部 SVG 图标与颜色区分实体角色：聚合根（立方体 / 橙）、内部实体（嵌套方块 / 灰）、只读视图（眼睛 / 青绿），字段使用字段图标 / 蓝色；名称在节点下方单行截断，悬停详情卡显示全名与完整信息。每个 Data 实体渲染为容器：展开态为头部 Data 节点 + `字段 · N` 分组容器（字段分组可折叠为紧凑标题条，展开时按行列排布字段节点；中心根节点容器展开、字段分组默认折叠，可点击标题或节点展开；其他数据文档默认紧凑节点，点击节点/容器标题展开或收起容器与字段，字段分组展开时默认打开）；展开/收起保持当前缩放并将对应容器居中（收起后容器消失时居中回退到节点）；容器标题标签点击折叠/展开同步；物理关联边源端连可见源字段节点（字段隐藏时回退源 Data 节点）、目标端连目标 Data 节点。默认展示当前域全部数据文档（不再限制 1 跳），当前选中的 Data 文档固定在画布中心并高亮，其他文档环绕布局、不再重复出现；单击当前文档节点展开/收起字段，单击其他文档节点展开/收起容器与字段，双击节点发送 `data-center` 同步左侧当前文档；默认环形布局按容器块规避重叠，根固定画布中心；左侧栏为单页（无页签），含「数据文档」显隐行（当前文档固定显示，其他文档默认显示、可点击隐藏/显示，隐藏后移除文档容器、字段与关联边，统计更新）、「关系字段」多选筛选（标题清空按钮）与「显示设置」章节（节点标签、小地图）以及「收起侧栏」按钮（收起后画布占满剩余宽度，画布左上工具栏提供展开按钮；仅当前嵌入会话内保持，切换外层文档重新渲染后恢复展开）；无顶部搜索框与标题栏；画布左上为「适应画布」与「可拖动 / 不可拖动」模式切换（默认不可拖动，只锁定节点与字段，画布仍可平移缩放），左下为缩放 `+`/`−`，支持拖拽节点（可拖动模式）、画布平移与滚轮缩放；悬停节点/字段/边显示详情卡（卡片带「引用」按钮，通过 `data-quote` 把摘要附加到输入框），仅 hover 展示、点击不锁定详情；点击节点展开/收起，点击空白或 `Esc` 清除悬停；断链校验问题列在图下方。左侧「打开」仍打开文档原生 Markdown 文件。
    - 选中 `type: glossary`（`docs/GLOSSARY.md`）文档时右侧改为可读的术语卡片（`Embeds` 内嵌自包含 HTML，不联网、不用 CDN），顶部可切换 `按领域分组` / `按术语分组`（预览内即时切换，不写入文件，重建后回默认按领域）：`按领域分组` 顶部为独立「全部领域」通用块（通配范围：适用于当前所有领域及以后新增领域，不列为具体领域、不复制进各领域），`全部领域` 术语只放通用块；其下按领域 key 列出 `docs/DOMAIN` 全部领域，领域组只列明确关联术语（多领域术语在每个关联领域分组各出现一次），无专属术语的领域显示空态；通用术语存在时每个领域组以纯文本提示「另含全部领域通用术语 N 条，同样适用于本领域」；`按术语分组` 按 `GLOSSARY.md` 文档顺序平铺全部术语且每条仅出现一次；`全部领域` 块与各领域组标题可点击收起/展开（默认展开，跳转到已收起的目标组时自动展开），领域标签可点击跳到按领域分组定位高亮对应领域组（`全部领域` 标签定位通用块），术语名为普通文本不可跳转，跳转使用按钮 + 内联 JS（不使用锚点导航）；每张卡片完整展示术语名、关联领域标签（`全部领域` 为独立通配标签）、`别名 / 禁止混用` 与 `含义`，长文本自动换行，页面可滚动；有 `- UI：` 字段的卡片在标签行左侧显示 `UI` 标签：无图时灰色、点击打开预览确认弹层；有图时青绿色、点击打开遮罩弹层查看截图，并可通过下方「✎ 替换」打开编辑弹层或「删除」清空截图（删除后保留空 `- UI：` 标记并删除截图文件，`UI` 标签变回灰色）；预览确认弹层点击画布后直接按 `⌘V` / `Ctrl+V` 粘贴，或点右上角「选择文件」选图（PNG / JPG / WebP），图片只载入画布预览、不自动保存；替换时预填当前截图；画布按图片自适应并保留固定 padding / margin，大图按最大宽高阈值等比缩小，小图保持原尺寸只留边距；底部操作只有「关闭」「确定」（关闭 / 点遮罩 / `Esc` / 标题栏圆形 `×` 均取消且不改动已有截图，确定才保存当前预览图）；超过 embed 消息 900KB 安全阈值时在 embed 内缩放并转 WebP 后保存，小图保留原格式；保存失败会回传错误并在弹层/查看弹层提示，保存 10s 无结果提示超时；确定后把图片保存到 `docs/assets/ui/glossary/`（每个术语 1 张，文件名由术语名 + 稳定哈希组成以防重名覆盖，替换时更新对应路径）并回写 GLOSSARY 的 `- UI：` 路径、刷新预览，不触发领域跳转与引用；每张卡片底部「引用」按钮把完整词条（术语名、关联领域、别名 / 禁止混用、含义）通过 `glossary-quote` 附加到输入框（`Composer.AttachQuote`，label `术语`，source `docs/GLOSSARY.md#<术语名>`）；在单张术语卡片内划词选中文本时弹出「引用」胶囊，只引用选中原文（source 指向该术语词条），跨多张卡片或选中非术语区域不弹出；格式问题列在页面顶部并把可解析术语照常展示；无术语时显示空态；左侧「打开」仍打开原生 `docs/GLOSSARY.md`。
    - 右侧详情顶部有「删除」按钮（不使用右侧「打开」，打开走左侧列表）：确认后删除当前文档文件；流程文档按流程树目录递归删除（当前流程 + 其 `children/` 全部子流程；目录内其他文件会在确认框中列出并一并删除，删除通知也会包含这些路径），旧平铺等非规范路径退化为只删当前文件。删除后将清空选中并刷新列表，同时通过 `notifyDocCleanup` RPC 注入提示并唤醒 AI 检查 `docs/**` 所有文档中的引用残留；删除子流程时提示会带上父流程，要求优先清理父流程的「子流程：」引用、步骤说明与编号，拿不准时先问用户；能力不可用或发送失败时 Toast 提示手动检查。
    - 实时刷新见下方「统一刷新」：单击立即重读该文件，内容未变不重渲染。
  - **计划**：全部为 Markdown，读取全局 `~/.opencode/plan/*.md`（按 `project` 归属当前工作区过滤）与工作区 `.scratch/**/*.md`，无筛选框、无格式徽标。点击（章节→源码定位行、打开→预览，与文档共用 `openFileInTab`）在右侧显示该 Markdown 的 H1–H6 可折叠标题树；点击标题进入原生文件 tab 的源码/文本视角并定位到该标题行（工作区内计划），点击「打开」按钮进入原生 Markdown 渲染预览（全局 `~/.opencode/plan` 计划因宿主限制只能预览）；右侧详情顶部有「删除」按钮，确认后删除当前计划文件（全局计划与 `.scratch` 计划均校验安全路径），清空选中并立即刷新列表；计划刷新见下方「统一刷新」，点击时立即重读；仅列出当前项目计划，正文结构自由。
  - **资料**：独立页签，扫描当前工作区中非内容文档的 Markdown（`README.md`、`AGENTS.md`、`ENVIRONMENT.md` 等）与 env / properties / yml / yaml / json / Docker 配置文本文件；已出现在文档页签的内容文档不重复显示。顶部工具栏按 `全部 / md / env / properties / yml / yaml / json / docker / 过滤目录` 分类过滤（不显示数量；分类允许重叠，例如 `compose.yml` 同时属于 `yml` 与 `docker`；`docker` 匹配 `Dockerfile*`、`.dockerignore`、`Dockerfile.dockerignore`、`compose*.yml/yaml`、`docker-compose*.yml/yaml`）：`全部`与类型筛选不包含被忽略目录，菜单末尾「过滤目录」单独只展示被忽略目录（含嵌套在普通目录下的忽略目录，黄色 `status-warning` + 「已忽略」标记），用户逐个展开懒加载查看。右侧有「刷新资料」图标按钮手动刷新；资料列表不自动轮询。目录树只判断每个目录是否存在至少一个排除内容文档后的匹配资料（`find` 边扫边跳过内容文档，命中即停），不预先枚举全部文件；没有资料的目录不显示，所有目录默认折叠、展开时才懒加载直接子项并探测子目录是否存在资料；`.git` 直接隐藏。右侧沿用详情模式：Markdown 显示 H1–H6 标题树并定位源码（选中后每秒重读标题），非 Markdown 显示文件信息；右侧详情顶部只放「删除」按钮（不放「打开」），确认后删除当前资料文件并刷新资料列表；打开文件走左侧每行的「打开」按钮。
  - **技术债（`docs/TECH-DEBT.json` 清单）**：技术债只记录在项目根 `docs/TECH-DEBT.json` 的 `items` 列表里；修复后删除对应条目，不写源码注释。必填 `kind`（设计/性能/可靠性/可维护性/兼容性/安全）、`severity`（高/中/低）、`title`、`defect`、`consequence`；可选 `id`、`reason`、`trigger`、`plan`、`codeRefs`（`[{ "path", "line"? }]`）：
    ```json
    {
      "title": "技术债清单",
      "items": [
        {
          "id": "cache-single-instance",
          "kind": "可靠性",
          "severity": "高",
          "title": "内存缓存仅单实例有效",
          "defect": "缓存放在进程内存里，多实例之间不共享",
          "reason": "当前只有单实例部署，先避免引入 Redis",
          "consequence": "多实例部署时各实例缓存不一致；进程重启后缓存丢失",
          "trigger": "开始多实例部署，或缓存数据需要跨实例共享时",
          "plan": "迁移到 Redis，并统一缓存失效策略",
          "codeRefs": [{ "path": "server/cache.ts", "line": 12 }]
        }
      ]
    }
    ```
    - 文件由 `gui/debt-schema.js` 解析校验；缺必填字段、非法枚举或未知字段显示为「标记问题」。
    - 页签左侧按 `codeRefs` 源码目录树展示条目（目录 → 文件 → 债条目，单链目录压缩，条目显示标题、级别和「未写触发条件」提示；无 `codeRefs` 归到「未关联代码」），顶部有 `类型` 与 `级别` 两个紧凑下拉（`Menu.OpenAsync`，只列项目实际出现的值及计数；筛掉当前选中条目时清空右侧）。
    - 右侧 `ui.embed` HTML 展示所有字段（缺必填/可选字段分别标注）与关联代码位置（点击打开源码），顶部有「删除」按钮：确认后读取 `docs/TECH-DEBT.json`、按当前条目字段核对后删除该单条，经 `debtSchema.validateDebtDoc` 校验后用 `Workspace.WriteFileAsync` 原子写回并刷新列表；任意文本选中后弹出「引用」胶囊，通过 `Composer.AttachQuote` 附加到输入框（source 为 `docs/TECH-DEBT.json#/items/<i>/<字段>`，label 为 `技术债`，成功后清空选区并隐藏胶囊）。
    - 页签直接读取 `docs/TECH-DEBT.json`（`Workspace.ReadFileAsync`；页签激活时每秒轮询整份清单，点击页签或条目立即重读，不监听目录），不扫描源码；`docs/TECH-DEBT.json` 不进入 8 类内容文档列表。
    - 记录规则：AI 故意留下已知上限/简化方案时在 `docs/TECH-DEBT.json` 的 `items` 新增条目（经 `debt` skill 用 `tools.debt.*` 读写，按技术债 schema 校验）；`trigger` 字段写何时必须回来处理。
  - **统一刷新**：不注册任何文件监听。切换页签时所有页签都重新加载对应数据（文档重载列表、计划重载、资料重新扫描、技术债重载）。文档 / 计划 / 技术债保持按当前页签互斥执行的每秒自动更新：文档页签每秒先扫描 `docs/**/*.md` 路径/mtime/size 检查列表变化（新增/删除/改名/修改时重载列表并刷新标题/类型，选中项已不存在时清空选中），无变化时只重读当前选中文档；计划页签每秒单飞扫描 `~/.opencode/plan/*.md` 与 `.scratch/**/*.md` 的路径/mtime 刷新列表，元数据变化或强制刷新时重载，选中计划文件不存在时清空选中并移除列表项，无变化时只重读当前选中计划；技术债每秒读整份 `docs/TECH-DEBT.json`；内容未变不重渲染、切走页签跳过；点击条目时立即重读。资料列表不自动轮询，只在进入页签或点击左侧顶部刷新按钮时刷新（资料刷新后选中项仍在当前树中时保留并重读选中 Markdown 标题）；右侧详情只要有选中项就每秒更新：资料选中 Markdown 每秒重读标题；资料目录全部按需懒加载。结果只存内存不落盘；文档/技术债用 generation 丢弃过期结果，计划刷新用单飞防重入并在落盘前校验当前目录；计划列表在切到计划页签、聚焦或元数据变化时重载，文档列表在首次加载或元数据变化时重载。
- GUI 插件提供 `canon_open_doc` 打开项目视图面板定位文档/计划；消息里的本地链接走 OpenCode 原生处理，不注册 `LinkHandler`。
- 项目视图面板依赖 macOS / Linux 的 POSIX shell（`sh`、`find`、`stat`、`cat`、`rm`），暂不支持 Windows；服务端 skills、插件工具与规则注入不依赖 POSIX shell。
- GUI 申请四个 capability：`process`（读 workspace 外的 `~/.opencode/plan` 与运行资料扫描命令）、`server-rpc`（调用服务端 RPC `getState` / `setEnabled` / `setMode` 读写当前项目 Store 状态，`notifyDocCleanup` 注入文档删除清理提示）、`embeds`（DOMAIN/Data ER/术语卡片/技术债 embed 渲染 `Embeds.CreateAsync` 与 `Embeds.Message` 引用回传：`domain-quote`/`data-quote`/`glossary-quote`/`debt-quote` → `Composer.AttachQuote`，`glossary-ui-save` 确认保存画布图片、`glossary-ui-delete` 触发删除截图，保存失败用 `Embeds.PostMessage` 回传 `glossary-ui-save-error`）与 `workspace-write`（文档/资料删除、技术债写回、UI 截图保存/删除用 `Workspace.DeleteFileAsync` / `Workspace.WriteFileAsync`）。

## 本地加载

在 `~/.config/opencode/opencode.json`：

```jsonc
{
  "plugins": ["/Users/yutao/IdeaProjects/opencode-canon"]
}
```

## 配置（可选）

项目状态存在 OpenCode 插件 Store（服务端 `ctx.storage`，key `project/<rootPath>`，值 `{ enabled, mode }`；缺失即关闭、默认模式 `none`）。不在项目内写配置文件，也不写 `$XDG_CONFIG_HOME/opencode/.scaffold-mode`；`/canon` 命令与 GUI 面板通过插件 RPC 读写同一份状态。

## 可选 CLI 与工具路由

规则注入在每次 `context` / `compaction` hook 时扫描当前进程 `PATH`（Node `fs`，不 spawn 子进程），仅对已安装的可选 CLI 追加提示；未安装则不提及，自动回退到对应模式的基础工具路由。注入文本由 `src/plugin.js` 插入 system prompt 前部（base harness 之后）。

工具路由分三种模式（由 hook 的 `event.tools` 直接工具表判断；有 `execute` 且无直接 `read`/`shell` 即 full Code Mode，无 `execute` 为直接工具模式）：

- **plain Code Mode**（release 默认，`full_codemode` 关闭）：按默认工具矩阵选择——文本搜索优先 `rg`、YAML/XML/TOML 数据解析优先 `yq`、JSON 数据解析优先 `jq`；`read` 用于源码与文档正文，`edit`/`write` 用于单文件精确小改；`execute` 还用于插件工具与多步编排。
- **full Code Mode**（`full_codemode` 开启，local/dev 默认或显式设置）：OpenCode 官方隐藏 `glob` / `grep` / `webfetch`，并将 `read` / `write` / `edit` / `patch` / `shell` / `websearch` pin 在 `execute` 的 Code Mode catalog；`read`/`write`/`edit`/`patch`/`shell` 通过 `execute` 内的 `tools.*` 调用，搜索/解析优先走 `tools.shell`（未安装对应 CLI 时可用系统命令）。
- **直接工具模式**（无 `execute` 的会话，如内置 `explore` 子代理或禁用 Code Mode 的自定义 agent）：只用当前可用的直接文件/搜索/编辑工具（无 `shell` 不提示 shell CLI，无编辑工具不提示写文件类 CLI），提示词不引导调用 `execute` / `tools.*` / `search`。

可选 CLI 列表：

- `yq`：YAML/XML/TOML 等结构化数据
- `jq`：JSON 解析
- `rg`：shell 文本搜索（行号/计数/过滤/管道/排除）

安装方式（装到已在 OpenCode 进程 `PATH` 中的目录后，下一模型请求即生效；新增 PATH 目录需重启 OpenCode）：

- macOS / Linux（Homebrew）：`brew install yq jq ripgrep`（`yq` 需为 mikefarah v4）
- Windows（winget）：`MikeFarah.yq`、`jqlang.jq`、`BurntSushi.ripgrep.MSVC`
- Windows（Scoop）：`scoop install main/yq jq ripgrep`
- 通用方式：`go install github.com/mikefarah/yq/v4@latest`；也可从 GitHub Releases 下载平台二进制。
- Linux 注意：部分发行版 `apt` 的 `yq` 是 Python 版，语法不同，勿用。

## 来源与许可

- 规则提示词（`rules/craft.md` 与 `src/mode.js` 规则归一化）以及 `review` / `audit` / `debt` skill 蒸馏自 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)（MIT），改为独立命令 `/canon` 与 Store 持久化；`debt` 对齐本仓库 `docs/TECH-DEBT.json` 清单约定。
- `grilling` / `grill-me` / `grill-with-docs` fork 自 [mattpocock/skills](https://github.com/mattpocock/skills)（MIT），见 `skills/grilling/LICENSE`。
- 文档模板与领域模型模板取自同作者 workaide 项目的文档体系并做通用化；`agent-guide` 由 workaide 版本泛化（必检目录参数化）。
- DATA ER 拓扑图内联 [@cosmos.gl/graph](https://github.com/cosmosgl/graph) v2.6.4（MIT），vendored 为 `gui/vendor/cosmos-graph-source.js`，许可注释见文件头。
