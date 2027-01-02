<!-- opencode-canon:begin -->

# 项目宪法

> 本「项目宪法」由 opencode-canon 插件写入与维护，是适用于全仓的跨目录、跨任务约束，AI
> 不得编辑其中内容。需要对本宪法条款做例外或补充时，写到「项目宪法」之外的章节（AGENTS.md 中本宪法之外的部分归项目自行维护）。

## 1. 文档体系

项目文档体系的目录布局、链内/链外划分、文档格式规范与文档归属见 `docs/AGENTS.md`（项目使用文档体系时）。

## 2. 跨目录通用规范

### 2.1 单一事实源与信息归属

- 代码是唯一事实：文档与注释是代码的投影，与代码冲突时改文档 / 注释，不改代码；代码与代码的冲突由 Git 历史裁决。
- 同一信息只在一个文档维护，其他文档引用不复制；发现重复即归并到唯一源，其余改为引用。
- 信息分层：一条规则只在最小公共适用目录写一次；父级写所有子目录共用的约定，子级只写本目录增量与例外，不复述父级已有规则。
- 跨文档引用用相对 Markdown 链接并指向唯一出处；具体链接与格式规范见 `docs/AGENTS.md`。
- 可执行流程与步骤不写进常驻 `AGENTS.md`；易变事实（版本号、数量、文件清单）归代码或配置；可由类型、lint、脚本强制的约束不写进文档。
- 差异主动修复：执行任何操作（读取 / 变更）时发现文档 / 注释与代码有差异，即主动修复文档 / 注释（不影响运行，无需用户授权）。

### 2.2 文档与注释当前态

- 文档与注释只表现当前设计意图，不写因果链（不记录「以前是什么 / 为什么改」）；历史与决策原因归 git log。
- 删除或迁移章节时删净并更新引用，不留指向已删章节的引用或正文占位。

### 2.3 文档与代码同交付

- 任何实质代码变更（新增功能 / 修改逻辑 / 架构调整），会话结束前必须同步文档——文档是交付物的一部分，不是可选项。
- 改动任一目录前先读该目录与父链的 `AGENTS.md`；目录边界、约定、命令、分层、易错点变化时，必须在同一次改动中更新对应 `AGENTS.md`，不允许只增不减。
- 项目按自身结构声明必须有 `AGENTS.md` 的顶层目录、插件与模块目录（可在根 `AGENTS.md` 或检查配置中声明）；简单目录允许只写 1～5 行差异或指向父级 `AGENTS.md`。
- 变更涉及目录结构、流程或命令时，同步更新引用它的文档；收尾核对无失效引用、过期规则与跨文件重复。

### 2.4 无单元测试与 DoD 验证

- 本体系的项目不写、不维护任何形式的单元测试：不引入单测框架、不写单测断言与 mock、不做组件测试、不设覆盖率门禁；与语言 / 框架无关，是硬性约束。
- 项目内已存在的单元测试（测试文件、单测依赖、单测脚本、CI 中的单测门禁）视为违规产物：随所在变更一并删除，不保留、不迁移。
- 改动交付前，AI 默认先在 standalone（本机直跑）对该改动目标做一次 DoD 验证——改动声称达成什么就在真实系统里验什么，以实测证据判定；这不是硬卡点，验证方式与强度由 AI 按改动复杂度自行判断，简单改动可不做。
- DoD 验证由 AI 自持，并随变更一起交付。

## 3. 阶段与兼容性

项目长期处于 alpha 阶段。任何改动都不做向后兼容：数据库结构、接口契约、技能与资源格式、客户端缓存格式都可以直接改，不写兼容列、兼容分支、双写或旧字段保留。

发布一律全量：改完直接构建并部署新镜像，旧镜像不参与兼容考虑。

<!-- opencode-canon:end -->

# opencode-canon

OpenCode 项目工程化脚手架插件（文档体系 + 工程规则强度 + 插件原生工具 + 桌面项目视图面板）。

- 结构：
  - `src/plugin.js`：server 入口（skills、`/canon`、插件原生工具注册、RPC 注册、context/compaction hook；按 OpenCode Store 中当前项目的 `{ enabled, mode }` 门控；每次 context/compaction hook 扫 `PATH` 检测可选 CLI，并按 `event.tools` 判断 plain / full Code Mode 或无 `execute` 的直接工具模式注入对应路由提示，插入 system prompt 前部）。
  - `src/docs-tools.js`：通过 `ctx.tool.transform` 注册 `docs` 命名空间唯一工具 `tools.docs.list`（`codemode: true`，不 pin；配合 `project-docs` skill 先 `search` 再调用）；以 Markdown 清单列出当前工作区 `docs/**/*.md` 中 frontmatter `type` 合法且 `title`、`description` 非空的内容文档（排除 `AGENTS.md`、`assets/`），不提供 read/write/patch。
  - `src/plan-tools.js`：通过 `ctx.tool.transform` 注册 `plan` 命名空间工具（`tools.plan.list` / `read` / `write` / `remove`，全部 `codemode: true`，不 pin；配合 `plan-*` skill 先 `search` 再调用）；仅操作 `~/.opencode/plan` 下 `project` 归属当前工作区的 Markdown 计划，校验 frontmatter `template` 与 `project`，不落盘失败。
  - `src/debt-tools.js`：通过 `ctx.tool.transform` 注册 `debt` 命名空间工具（`tools.debt.list` / `add` / `update` / `remove`，全部 `codemode: true`，不 pin；配合 `debt` skill 先 `search` 再调用）；操作当前工作区 `docs/TECH-DEBT.json`，写前用 `gui/debt-schema.js` 校验，支持按 `id` 更新/删除与缺省自动生成 `debt-N`。
  - `src/adr-tools.js`：通过 `ctx.tool.transform` 注册 `adr` 命名空间工具 `tools.adr.list` / `get` / `write` 与结构化操作 `create` / `move` / `rename`（`codemode: true`，不 pin；配合 `adr-docs` skill）；扫描 `docs/adr/**`，返回决策树、引用与结构校验问题；`get` 遇格式非法抛错，`write` 接收完整候选稿、校验现有文档与工作区后原子写回，失败抛错不落盘；已有非法文档用底层文本工具修复后再复验。
  - `src/flow-tools.js`：通过 `ctx.tool.transform` 注册 `flow` 命名空间工具 `tools.flow.list` / `get` / `write` 与结构化操作 `create_subflow` / `move` / `rename`（`codemode: true`，不 pin；配合 `flow-docs` skill）；复用 `gui/flow-tree.js` 扫描 `docs/flows/**`，返回流程树、父子流程引用与结构问题；`get`/`write` 校验语义同其它类型，写入前校验工作区跨文档引用。
  - `src/domain-tools.js`：通过 `ctx.tool.transform` 注册 `domain` 命名空间工具 `tools.domain.list` / `get` / `write` 与结构化操作 `add_entity` / `add_relation` / `rename_entity`（`codemode: true`，不 pin；配合 `domain-docs` skill）；复用 `gui/domain-graph.js` 扫描 `docs/DOMAIN/**`，解析聚合根/只读视图清单与实体本体、跨域关系与结构问题；`get`/`write` 校验语义同其它类型。
  - `src/data-tools.js`：通过 `ctx.tool.transform` 注册 `data` 命名空间工具 `tools.data.list` / `get` / `write` 与结构化操作 `add_field` / `add_relation` / `rename`（`codemode: true`，不 pin；配合 `data-docs` skill）；复用 `gui/data-graph.js` 解析 DATA 文档字段与同域物理关联、校验断链/自关联/跨域/字段格式与源字段存在性。
  - `src/glossary-tools.js`：通过 `ctx.tool.transform` 注册 `glossary` 命名空间工具 `tools.glossary.get` / `write`（`codemode: true`，不 pin；配合 `glossary-docs` skill）；`get({ term? })` 无参返回 `docs/GLOSSARY.md` 整篇原文，传 `term`（KV key）返回该术语 Markdown 章节；`write({ content })` 接收整篇候选稿并按 `gui/glossary.js` 校验 frontmatter、`## 术语` / `### 术语`、重名、必填字段、`关联领域` 引用与可选 `UI` 字段（空值 = UI 术语无截图；非空路径须位于 `docs/assets/ui/glossary/`、扩展名 png/jpg/jpeg/webp 且图片存在）后原子写回；不提供 `list`。
  - `src/context-tools.js`：通过 `ctx.tool.transform` 注册 `context` 命名空间唯一工具 `tools.context.index({ type? })`（`codemode: { pinned: true }`，常驻 Code Mode catalog）；`type` 可选 `all` / `glossary` / `domain` / `adr` / `flow` / `data`（不传 = `all`）；扫描 `docs/GLOSSARY.md`、`docs/DOMAIN/**`、`docs/adr/**`、`docs/flows/**`，每次执行做全仓校验并返回纯 Markdown 摘要索引（`# GLOSSARY`（`- 术语（关联领域）`）/ `# DOMAIN` / `# ADR` / `# FLOW` / `# DATA`；每条仅摘要标题与 path 或术语与关联领域，FLOW 保留父子缩进，DATA 按域分节；不含含义/description/关系/物理关联明细，详情由对应类型 `get` 或 `tools.glossary.get` 读取）与全仓 issues。
  - `src/doc-files.js`、`src/doc-indexes.js`、`src/doc-tool-kit.js`、`src/doc-structured.js`：文档工作区遍历/安全原子写、GLOSSARY/DOMAIN/DATA/ADR/FLOW 唯一解析与校验源（`list`/`get`/`write` 与 `context.index` 共用）、`get`/`write` 抛错语义（现有文档或候选不合法均抛错不落盘）与结构化编辑操作。
  - `src/gui-require.js`：插件 `src` 加载 `gui/*.js`（CommonJS）的唯一入口；每次插件重新加载首次 `requireGui` 前清理 `gui/` 下的 `require.cache`，避免长驻服务热重载后混用新旧 GUI 模块。
  - `gui/glossary.js`：`docs/GLOSSARY.md` 扁平 KV 术语解析与校验（frontmatter、`## 术语`、`### 术语` 唯一、必填 `别名 / 禁止混用` / `含义`、可选 `关联领域`（不写或 `全部` = 全部领域，领域 key 必须存在于 `docs/DOMAIN/<域>`）、可选 `UI`（空值 = UI/交互术语无截图；非空值须位于 `docs/assets/ui/glossary/`、png/jpg/jpeg/webp 且文件存在；重复字段/非法路径/缺失图片记 issue）、`###` 章节原文提取、`updateTermUi` 回写某术语 UI 行）；GUI 与 `tools.glossary.get`/`write`、`tools.context.index` 共用。`gui/glossary-render.js`：术语卡片自包含 HTML 渲染（非图谱、不引 Cosmos），顶部 `按领域分组` / `按术语分组` 切换（预览内 JS 即时切换，默认按领域，不持久化）；按领域时顶部独立「全部领域」通配块（适用当前及以后新增领域，不列为具体领域、不复制进各领域），其下按领域 key 列出 `docs/DOMAIN` 全部领域（多领域术语在每个关联领域组出现，空领域显示空态，通用术语存在时领域组纯文本提示同样适用）；按术语时按 GLOSSARY 文档顺序平铺且每条仅一次；全部领域块与领域组标题可点击收起/展开（默认展开，跳转到已收起目标组时自动展开），领域标签可点击跳到按领域分组定位高亮对应领域组（全部领域标签定位通用块），术语名不可点击跳转，跳转用按钮 + 内联 JS、不用锚点导航；卡片完整显示术语名、关联领域标签（全部领域为独立通配标签）、别名/禁止混用、含义，长文本换行、页面滚动；有 `- UI：` 字段时标签行左侧显示 `UI` 标签：无图灰色、点击打开预览确认弹层，有图青绿色、点击打开遮罩弹层查看 data URL 截图并可用下方「✎ 替换」打开编辑弹层或「删除」清空截图（删除回传 `glossary-ui-delete`，宿主删除未被其他术语引用的截图文件并把该术语 `- UI：` 置空，保留空标记、标签变灰；删除旧文件失败只提示不静默）；上传/编辑弹层点击画布后支持直接 ⌘V/Ctrl+V 粘贴或右上角「选择文件」（隐藏 file input，PNG/JPG/WebP），图片只载入画布预览、不自动保存，替换时预填当前截图；底部操作只有「关闭」「确定」，关闭/遮罩/Esc/圆形 `×` 图标取消不改动已有截图，点「确定」才回传 `glossary-ui-save`；画布按图片自适应并保留 padding/margin（大图按最大宽高阈值等比缩小，小图保持原尺寸只留边距），查看弹层同样 padding/margin 且「替换」「删除」放在图片下方操作区不覆盖图片；超过 embed 消息 900KB 安全阈值的图片在 embed 内用 canvas 缩放并转 WebP 到阈值内，小图保留原格式；宿主保存/删除失败用 `Embeds.PostMessage` 回传 `glossary-ui-save-error`（弹层/查看弹层显示错误并恢复「确定」可用，保存 10s 无结果提示超时）；图片 data URL 由 `init.js` 读取后按路径去重注入 `uiImages`；确定后图片保存到 `docs/assets/ui/glossary/`、GLOSSARY 的 `- UI：` 路径回写并刷新预览；每张卡片底部「引用」按钮回传 `glossary-quote`（完整词条：术语名/关联领域/别名/含义，label `术语`，source `docs/GLOSSARY.md#<术语名>`），卡片内划词选中单卡文本时弹出「引用」胶囊只引用选中原文，跨卡片或非术语选区不弹出；格式问题置顶显示并把可解析术语照常展示。
  - `gui/domain-graph.js`：DOMAIN/data 路径解析、`DOMAIN.md` 的 `## 聚合根`/`## 只读视图` 清单与实体本体解析、跨域实体关系聚合与结构校验（GUI 与 `tools.domain.list`/`tools.context.index` 共用）；`gui/domain-render.js`：DOMAIN 实体拓扑图自包含 HTML 渲染，内联 `gui/vendor/cosmos-graph-source.js` 画曲线边与点交互（DOM 容器/节点层 `pointer-events:none`，节点悬停/点击/拖拽走 Cosmos 点机制，容器空白/标题区由自定义命中层识别）；全部节点统一圆角方形图标节点，仅用内部 SVG 图标与颜色区分域、聚合根、只读视图、内部实体与 Action/Function/事件，名称在节点下方单行截断并悬停详情卡展示全名、所属域与完整信息（仅 hover 展示、click 不锁定，卡片可交互并带「引用」按钮）；只读视图统一收进域容器内的「只读视图」分组容器，聚合根保持直接挂在域容器；当前域用主色容器+主色光晕，1 跳邻域统一灰色容器，默认只露出被当前域跨域关系指向的具体聚合根/只读视图，跨域连线精确连到具体实体，点击邻域域节点原位展开/收起该域全部聚合根与只读视图；成员连线继承域色并增强可见度；容器套容器：域容器 → 聚合根/只读视图容器 → 内部实体容器 / Action·Function·事件分组容器 → Action/事件容器 → 叶子（折叠态为紧凑节点，展开态为嵌套容器）；Action 与事件本身也是容器，点击展开显示关联叶子（Action 产生的事件 / 事件触发的 Action），嵌套叶子固定为终端（无展开角标、不可继续展开或生成关系），Function 不参与事件关联，容器内部按行列换行排布，容器大小由内容加按节点尺寸比例的内边距/间距计算（左右 0.6×、顶部 0.7×、底部 1.2×、间距 0.8×，随缩放等比缩放），域容器间按同一间距避让，布局预留、渲染与拖拽边界共用同一公式；每个容器标题标签可点击折叠/展开（分组折叠保留紧凑标题条如 `Action · 8`；标题单击切换、按住拖动仍拖容器）；聚合根展开内部实体与 Action/Function/事件，只读视图展开 Function；展开/收起为 200ms 动态过渡（新节点从父节点向外展开、成员连线同步生长、其余节点/关系线/容器平滑跟随），展开/收起保持当前缩放并将目标容器居中，不触发全图适应；拖拽子容器优先：命中节点图标拖对应容器，命中容器空白/标题区拖最深层容器，容器连同全部后代整体移动、叶子单独移动，均钳制在直接父容器内边距内；引用通过详情卡「引用」按钮回传 `domain-quote` 消息给 `Composer.AttachQuote`（`source` 指向 `DOMAIN.md#<实体/节点路径>`）；左侧含节点类型图例（纯图例）、跨域关系筛选、领域/聚合根/只读视图/内部实体数据列表与显隐开关（默认全显示，当前域固定不可隐藏，隐藏域/聚合根/内部实体连同其子树与相关连线隐藏，父域/父聚合根隐藏时子项置灰禁用，节点类型计数随实际显示更新）与显示设置（节点标签/小地图），支持小地图与画布左上「适应画布」+「可拖动 / 不可拖动」模式切换（默认不可拖动，只锁定节点/容器，画布仍可平移缩放）。
  - `gui/data-graph.js`：Data 路径解析、`## 字段` 行（``- `字段名`（类型，必填|可选）：说明``）解析、`## 物理关联` 类型化字段引用链接（`归属 / 引用 / 派生 → 字段 xxx → 同域目标实体 Data`）解析与 Data 关系图构建（GUI 与 `tools.context.index` 共用），校验断链、自关联、跨域物理关联、字段格式与物理关联源字段存在性；`gui/data-er-render.js`：UnifiedModel 风格 DATA ER 拓扑图自包含 HTML 渲染，内联 `gui/vendor/cosmos-graph-source.js`（`@cosmos.gl/graph@2.6.4` MIT 的 UMD 源码字符串模块，不联网、不用 CDN）的 Cosmos 曲线边/点交互/缩放与 DOM 容器/图标节点层（统一圆角方形图标节点 + 下方标签、悬停详情卡）；只展示当前 Data 文档所属域的节点与同域物理关联（无域筛选）；节点图标与颜色按实体角色区分（聚合根/内部实体/只读视图，角色来自 DOMAIN 物理源映射），字段节点使用字段图标/蓝色；每个 Data 实体渲染为容器：展开态 = 头部 Data 节点 + `字段 · N` 分组容器（字段分组可折叠为紧凑标题条，展开时按行列排布字段节点；中心根节点容器展开、字段分组默认折叠，其他文档默认紧凑节点，点击节点/容器标题展开或收起容器与字段；展开/收起保持当前缩放并将对应容器居中（收起后容器消失时居中回退到节点）；容器标题标签点击折叠/展开同步）；物理关联边源端连可见源字段节点（字段隐藏时回退源 Data 节点）、目标端连目标 Data 节点；详情卡仅 hover 展示，卡片带「引用」按钮支持节点/字段/关系引用（`data-quote`），点击节点展开/收起、双击同步中心、点击字段不锁定详情；默认展示当前域全部数据文档（不再限制 1 跳），当前文档固定在画布中心并高亮，其他文档环绕布局且不重复出现；环形布局按容器块规避重叠；左侧单页（无页签）含「数据文档」显隐行（当前文档固定显示，其他默认显示可隐藏/显示，隐藏后移除容器/字段/关联边）、「关系字段」多选筛选（标题清空按钮）、「显示设置」章节（节点标签、小地图）与侧栏收起/展开；无顶部搜索框与标题栏，收起侧栏后画布左上工具栏提供展开按钮；画布左上「适应画布」+「可拖动 / 不可拖动」模式切换（默认不可拖动，只锁定节点/字段，画布仍可平移缩放）、左下缩放 +/−，节点/边详情仅 hover 展示，点击空白或 `Esc` 清除悬停。
  - `skills/`：内置 skills 清单与职责见 `skills/README.md`；`plan-*`/`debt`/`project-docs`/`flow-docs`/`domain-docs`/`data-docs`/`glossary-docs`/`adr-docs` skill 分别说明对应工具在未列出时先 `search` 再调用；内容文档模板在 `skills/project-docs/assets/{business,role,architecture,docs-agents}.template.md`、`skills/domain-docs/assets/domain.template.md`、`skills/data-docs/assets/data.template.md`、`skills/glossary-docs/assets/glossary.template.md`、`skills/adr-docs/assets/adr.template.md` 与 `skills/flow-docs/assets/flow.template.md`，计划模板为 `plan-add/assets/plan.template.md`；各文档类型由对应 skill 维护并在 `project-docs` 中委派；领域、流程、Data、ADR 与术语表改动前后分别用 `tools.domain.*` / `tools.flow.*` / `tools.data.*` / `tools.adr.*` / `tools.glossary.*` 与 `tools.context.index` 校验（单文档 `get`/`write` 抛错语义见规则），高频改动可按需使用结构化操作；计划全部为 Markdown。
  - `src/constitution.js`：项目启用时把 `assets/constitution.md` 写入/刷新项目根 `AGENTS.md` 的受控区块（`<!-- opencode-canon:begin/end -->`；已有区块原位替换、块外内容不重排；`/canon off` 不删）；`assets/constitution.md` 是通用宪法模板，不含项目专属目录或路径链接。
  - `src/project.js`：OpenCode Store 项目状态读写（`ctx.storage` key `project/<rootPath>`，值 `{ enabled, mode }`，只有 `enabled: true` 启用）。
  - `src/rpc.js`：服务端 RPC 契约（`getState` / `setEnabled` / `setMode` / `notifyDocCleanup`），供 GUI 面板读写当前项目 Store 状态，并在删除文档后通过 `ctx.session.synthetic(..., resume: true)` 向当前会话注入引用清理提示并唤醒 AI（流程子文档附带父流程路径，优先清理父流程引用残留）；同步见 `src/plugin.js`。
  - `src/plan-guidance.js`：项目启用时向 Plan agent 提示词追加 `plan-*` skills 指引，关闭/卸载时移除。
  - `src/mode.js`、`src/instructions.js`、`rules/craft.md`：规则强度归一化与注入（`none` 无 / `lean` 精简 / `grill` 确认，默认 `none`）；`src/instructions.js` 统一生成工具路由块，路由为正向默认工具矩阵：文本搜索优先 `rg`、YAML/XML/TOML 数据解析优先 `yq`、JSON 数据解析优先 `jq`，源码正文与单文件精确小改保留 `read`/`edit`（CLI 缺失时可回退系统命令或其他可用工具），架构/决策/流程/领域/Data/术语上下文先调用 `tools.context.index` 按需传 `type` 取紧凑摘要索引、再用对应类型 `get`（术语用 `tools.glossary.get`）读文档，仍不理解再按需读 L1/L2；分 plain / full Code Mode / 直接工具三套（plain 顶层 `read`/`grep`/`glob`/`edit`/`write`/`patch`/`shell`，`execute` 调插件工具；full 按 OpenCode 官方行为隐藏 `glob`/`grep`/`webfetch`，用 `execute` 内的 `tools.read`/`tools.edit`/`tools.write`/`tools.patch`/`tools.shell`，搜索/解析优先走 `tools.shell`；无 `execute` 的会话如 `explore` 子代理只用当前可用的直接工具，不提示 `execute`/`tools.*`/`search`）；按 `PATH` 检测动态追加可选 CLI（`yq`/`jq`/`rg`）提示；三档都注入基础工具路由与当前可用 CLI 提示，`lean` 注入 Ponytail 核心规则，`grill` 另加 Grill gate；`rules/craft.md` 只保留模式规则。
  - `gui/`：Desktop 2.7 Psychoscript GUI 插件（`plugin.toml` capability `process` / `server-rpc` / `embeds` / `workspace-write` + CommonJS `init.js`/`meta.js`/`flow-tree.js`/`path-utils.js`/各 `*-schema.js`/`*-render.js`/`scan-ignore.js`），通过 `Server.RpcAsync` 调用服务端 RPC 读写当前项目 Store 状态；四个页签（文档/计划/资料/技术债）均为「左列表 + 右列表详情」，打开文件统一走左侧列表「打开」，右侧详情只放「删除」；普通文档/计划只展示 Markdown H1–H6 标题树并跳原生文件 tab，不自定义文档/计划 embed（DOMAIN 文档右侧为实体拓扑图 embed，Data 文档右侧为 ER 拓扑图 embed，GLOSSARY 文档右侧为术语卡片 embed：`gui/glossary-render.js` 支持按领域/按术语双视图切换、分组折叠、领域标签跳转、UI 标签与截图弹层/上传替换/删除、卡片引用与单卡划词引用，`全部领域` 为独立通配块、领域组列 `docs/DOMAIN` 全部领域；GLOSSARY 仍留在文档页签，不新增页签）；文档树顶层目录按 `L1/` → `DOMAIN/`（`docs/DOMAIN`）→ `FLOW/`（`docs/flows`）→ `ADR/`（`docs/adr`）→ `L2/` → 其他目录名称排序（`docs/DOMAIN`/`docs/flows`/`docs/adr` 分别显示为「DOMAIN/」「FLOW/」「ADR/」）；选中 `type: domain` 文档时右侧渲染实体拓扑图（`gui/domain-render.js`，Cosmos 曲线边与点交互、DOM 图标与容器层；统一圆角方形图标节点以图标+颜色区分域/聚合根/只读视图/内部实体/行为，节点/标签随缩放等比缩放，名称在下方截断、悬停详情卡显示全名与所属域并可点「引用」；只读视图统一收进域内「只读视图」分组，聚合根直接挂在域容器；当前域主色容器+主色光晕，1 跳邻域统一灰色容器并在外圈默认只露出被当前域跨域关系指向的具体聚合根/只读视图，跨域连线精确连到具体实体，点击邻域域节点原位展开/收起该域全部聚合根与只读视图；容器套容器：域 → 聚合根/只读视图 → 内部实体 / Action·Function·事件分组 → Action/事件容器 → 叶子，折叠态紧凑节点、展开态嵌套容器，内部行列换行布局；Action 与事件本身也是容器，展开显示关联叶子（Action 产生的事件 / 事件触发的 Action），嵌套叶子固定终端、不可再展开或生成关系，Function 不参与事件关联，比例内边距/间距与域容器最小间距避让；聚合根展开内部实体与 Action / Function / 事件，只读视图展开 Function；展开/收起 200ms 动态过渡与连线生长，展开/收起保持当前缩放并居中目标容器；容器标题标签点击折叠/展开（分组折叠保留紧凑标题条），标题单击切换、拖动仍拖容器；拖拽子容器优先，命中节点图标拖对应容器，命中容器空白/标题拖最深层容器，容器带全部后代移动、叶子单独移动并钳制在直接父容器内边距内；详情仅 hover 展示、点击不锁定，支持关系筛选、小地图、可拖动/不可拖动模式切换（默认不可拖动，画布平移缩放保留），选中 `type: data` 文档时右侧渲染 UnifiedModel 风格 ER 拓扑图（`gui/data-er-render.js` 内联 Cosmos Graph，只展示当前 Data 文档所属域与同域物理关联，无域筛选；统一尺寸圆角方形图标节点按实体角色区分聚合根/内部实体/只读视图，字段节点使用字段图标；每个 Data 实体渲染为容器，展开时显示头部节点与 `字段 · N` 分组容器，字段默认折叠、展开实体后显示；中心根节点容器展开且字段分组默认折叠、可点击标题或节点展开，其他文档默认紧凑节点、点击节点/容器标题展开或收起容器与字段；展开/收起保持当前缩放并将对应容器居中（收起后容器消失时居中回退到节点）；容器标题标签点击折叠/展开；物理关联边从源字段节点连到目标 Data 节点；详情仅 hover 展示，卡片带「引用」按钮支持节点/字段/关系引用，双击节点同步左侧当前文档，默认展示当前域全部数据文档，左侧单页数据文档显隐开关、关系字段筛选与清空、显示设置与侧栏收起/展开，适应画布/可拖动模式切换），其他文档仍显示标题骨架，`FLOW/` 内按流程目录树渲染（隐藏 `children/` 与流程目录中间层），根流程按目录路径排序，子流程按父流程正文 `子流程：` 引用的步骤编号（如 `1.1`、`1.2`）排序并显示「编号 + 短标题」，支持多层折叠；`flow-tree.js` 导出 `flowFolderPath`（流程目录删除目标）与 `flowParentPath`（父流程文档路径）；删除文档用 `Workspace.DeleteFileAsync`（流程目录递归删除（目录内其他文件会在确认框列出并一并删除并纳入删除通知；旧平铺等非规范路径退化为单文件）），资料删除单文件，技术债条目校验后 `Workspace.WriteFileAsync` 写回；删除文档后调用 `notifyDocCleanup` RPC 唤醒 AI 巡检 `docs/**` 引用残留（子流程附带父流程）；「资料」页签按后缀分类过滤（末尾「过滤目录」单独展示忽略目录），只显示确有当前类型资料的目录，目录只做存在性探测（命中即停）、全部默认折叠并按需懒加载，忽略目录用黄色 + 「已忽略」标记；打开/预览/源码定位与刷新行为（所有页签进入即重载列表；文档/计划/技术债列表每秒自动更新，资料列表不自动轮询、仅进入页签与左侧刷新按钮手动刷新；所有页签右侧详情选中后每秒更新）统一见 `README.md`「项目视图面板」。
- 规则：
  - 给 AI 消费的插件工具默认返回 Markdown / 纯文本 `{ content: string }`，不声明 `output` Schema：Code Mode 直接得到文本字符串，直接调用展示 `content`；只有需要程序消费的结构化返回才声明 `output` Schema 并返回 `{ output, content: string }`。
  - 类型化文档工具：`list` 与 `tools.context.index` 校验全仓并返回 issues（不抛错）；单文档 `get` 遇现有文档格式非法抛错、`write` 遇现有文档或候选不合法抛错且不落盘（通过后原子写回）；结构化操作同样先校验再原子写；已有非法文档的修复走底层文件工具，修复后再用类型化工具/索引复验。
  - 规则提示词：`rules/craft.md` 与 `src/instructions.js` fallback 必须同步；基础工具路由块只在 `src/instructions.js` 维护，`rules/craft.md` 不复制；三档强度 `none`（基础工具路由 + 已安装 CLI 提示）/ `lean`（Ponytail 核心：最小完整改动、Bug fix 三态、技术债写入 `docs/TECH-DEBT.json`）/ `grill`（`lean` + 每轮方案确认 gate，契约对齐并入 gate）；`isFullCodeModeTools(event.tools)` 按直接工具表判断 full Code Mode（有 `execute` 且无直接 `read`/`shell`），无 `execute` 时传 `directOnly: true` 及直接工具表的 `hasShell` 选择直接工具路由块并按能力裁剪 CLI 提示；`getScaffoldInstructions(mode, available, { fullCodeMode, directOnly, hasShell })` 选择对应路由块；可选 CLI 提示在每次 `context`/`compaction` hook 由 `detectCliTools()` 扫 `PATH` 生成，未安装不注入，安装/卸载后下一次模型请求生效（新增 PATH 目录需重启刷新进程 PATH）；`debt` skill 与 `gui/debt-schema.js` 的清单字段约定同步；技术债清单不得替代校验/错误处理/安全/无障碍/用户明确要求。
  - 不把 IDE/远端能力塞进本插件（那是 `opencode-idea`）。
  - 文档为 Markdown：`gui/doc-schema.js` 校验 frontmatter `type`/`title`/`description`（8 类：business/role/architecture/domain/data/flow/glossary/adr，`description` 必填）；面板右侧除 DOMAIN 渲染实体拓扑图 embed、Data 渲染 ER 拓扑图 embed、GLOSSARY 渲染术语卡片 embed（按领域/按术语双视图）外，其余文档只显示 H1–H6 标题树并跳转原生文件，不自定义渲染文档；计划同样只认 Markdown frontmatter `template`/`project` 并显示标题树，无 JSON 计划与 embed 渲染；技术债清单 schema 在 `gui/debt-schema.js`，技术债 embed HTML 渲染在 `gui/debt-render.js`（技术债页签读取 `docs/TECH-DEBT.json`，右侧「删除」按 schema 校验后写回单条；`tools.debt.*` 负责增删改查）；资料页签黑名单目录来自 `scanIgnore.DEFAULT_IGNORE_DIRS` + `.workdesk-test` + 嵌套 Git 仓库，隐藏 `.git`；调整时同步 schema、渲染器、skill 与文档。
  - 中文优先；不自动 commit/push。
  - GUI 目前是 Psychoscript CommonJS（`gui/*.js`）；`node` 直接测试需放 `type: commonjs` 临时目录（包根是 `type: module`）；`task.spawn` 只接受函数（如 `task.spawn(() => fn())` / `task.spawn(async () => {})`），传 Promise 会抛 `task.spawn needs a function` 并中断轮询链。
  - OpenCode 加载 GUI 插件时单文件硬限制 2MiB、单目录 16MiB；`gui/vendor/` 只允许 `cosmos-graph-source.js`（`@cosmos.gl/graph@2.6.4` MIT 的 UMD 源码字符串模块）这一个图库 vendor 文件，其他 vendor 大文件（Mermaid/Markdown 解析器等）仍禁止，预览统一走原生文件 tab。
  - 校验：`opencode plugin list` 确认本地插件被识别。
  - 来源：规则提示词与 `review`/`audit`/`debt` skill 蒸馏自 DietrichGebert/ponytail（MIT）；模板源自 workaide 文档体系并通用化；grilling 系列 fork 自 mattpocock/skills（MIT）。
