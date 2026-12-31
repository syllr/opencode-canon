# opencode-canon

OpenCode 项目工程化脚手架插件：Markdown 文档体系、工程规则强度、Plan 预览、代码注释契约与调用拓扑、技术债清单、插件原生工具与桌面项目视图面板。

## 功能

### 服务端（skills / commands / tools / hooks）

- 内置 skills（仅项目启用时注册）：
  - `project-docs`：文档体系入口，维护 `docs/L1` 业务与角色、`docs/L2` 架构与数据模型、独立流程分组 `docs/flows`（面板显示为「流程」）、对齐；5 类业务/角色/架构/流程/数据模型模板在 `skills/project-docs/assets/`，领域与术语模板在 `skills/domain-modeling/assets/`。
  - `domain-modeling`：维护各域 `DOMAIN.md`、`docs/GLOSSARY.md`、`docs/adr/`；域、术语与 ADR 模板在 `skills/domain-modeling/assets/`。
  - `agent-guide`：维护子目录 `AGENTS.md`（`docs/AGENTS.md` 归 `project-docs`，不要求其标记），附通用 `check-agents.mjs`（必检目录参数化，跳过嵌套 Git 仓库/子模块）。
  - `grilling` / `grill-me` / `grill-with-docs`：分轮追问方法、手动追问入口与「追问 + 领域文档落盘」组合（上游 mattpocock/skills，MIT，已蒸馏）。
  - `analyze-module-relations`：轻量 Skill（短说明 + `scripts/extract-relations.mjs` 确定性提取候选），分析同层 DDD 关系并更新 `architecture/domain-relations.md` 的域间关系。
  - `plan-add` / `plan-edit` / `plan-manage` / `plan-tidy`：管理全局 `~/.opencode/plan/` Markdown 计划（按 `project` 归属当前项目）；通过 `tools.plan.list` / `read` / `write` / `remove` 读写与删除；frontmatter 保留 `template: opencode-canon/plan` 与 `project`；写入前先用自然语言说明计划的归属、文件名、章节/任务流程与改动要点（不贴 Markdown 原文），等待用户明确确认后再写入。
  - `codegraph`：用 `tools.codegraph.*` 做符号搜索、单符号源码/调用链、调用方/被调用方、修改影响面与 `codegraph.json` 配置查询/更新；工具未列出时先 `search({ namespace: 'codegraph' })`。
  - `contract`：通过 `tools.contract.scan` / `inspect` / `set` / `remove` 维护代码文档注释里的 `@contract` 标记（扫描候选、检查声明状态、打上/修改/删除 inbound/outbound/job 标签），查看契约页签（含调用拓扑图）；不维护契约 JSON。
  - `review` / `audit` / `debt`：只读/固定格式中文 skill——`review` 审查当前改动、`audit` 全仓审计（固定分组 + 四段式报告，不写单测）、`debt` 查看/记录/清理 `docs/TECH-DEBT.json` 技术债清单。
  - `code-clean`：配置或运行项目自己的 lint/formatter/typecheck 规则；识别语言与已有质量配置后优先复用项目命令，缺配置时先给最小方案、经用户确认后才写配置（语言细则在 `skills/code-clean/references/` 的 Go/Java/Python/JS+TS）；不自动安装依赖、不替换已有工具。
- 项目宪法写入：项目启用时（`/canon <模式>`、面板启用、插件加载发现已启用）由插件把通用项目宪法模板（文档体系、跨目录通用规范、阶段与兼容性，不含项目专属目录）写入/刷新项目根 `AGENTS.md` 的受管区块 `<!-- opencode-canon:begin -->` … `<!-- opencode-canon:end -->`；只替换受管区块，块外项目内容与目录架构原样保留；`/canon off` 不删除项目宪法。
- 项目开关与规则强度都持久化在 OpenCode 插件 Store（服务端 `ctx.storage`，key `project/<rootPath>`，值 `{ enabled, mode }`）：每个项目一份，`enabled: true` 才启用；关闭后不加载 skills、不注册插件工具、不注入规则。GUI 面板通过插件 RPC（`getState` / `setEnabled` / `setMode` / `notifySlowContract`）读写状态或上报契约刷新超时，不读写项目文件。启用时后台准备 CodeGraph（固定 1.5.0，首次下载并校验 SHA256 到 `~/.opencode/canon/codegraph/`，项目索引建在外部缓存目录并通过项目内被忽略的 `.codegraph` 软链接访问）。
- 插件原生文档清单工具（`ctx.tool.transform` 注册，命名空间 `docs`，仅项目启用时存在；唯一工具 `codemode: true`，不 pin；配合 `project-docs` skill 先 `search` 再调用）：
  - `tools.docs.list`：列出 `docs/**/*.md` 内容文档的 path/type/title，可按 `type` 过滤；结构化 `output` 为数组，`content` 为 JSON 文本；文档内容直接用普通文本文件读写，不再提供 read/write/patch 工具。
- 插件原生计划工具（`ctx.tool.transform` 注册，命名空间 `plan`，仅项目启用时存在；4 个工具全部 `codemode: true`，不 pin；配合 `plan-*` skills 先 `search` 再调用；只操作当前项目归属的 `~/.opencode/plan` Markdown 计划）：
  - `tools.plan.list`：列出当前工作区的计划元数据（name/path/title/project/modified/size/tasks），不列其他项目；结构化 `output` 为 Plan 数组，`content` 为 JSON 文本；
  - `tools.plan.read`：读取计划原文；
  - `tools.plan.write`：创建/替换计划，校验 frontmatter `template: opencode-canon/plan` 与 `project`；
  - `tools.plan.remove`：校验 frontmatter `project` 归属当前工作区后删除计划。
- 插件原生技术债工具（`ctx.tool.transform` 注册，命名空间 `debt`，仅项目启用时存在；4 个工具全部 `codemode: true`，不 pin；配合 `debt` skill 先 `search` 再调用；操作 `docs/TECH-DEBT.json`，写前按技术债 schema 校验）：
  - `tools.debt.list`：读取清单条目与校验问题；文件不存在返回空列表；结构化 `output` 为 `{ path, exists, title, items, issues }`，`content` 为 JSON 文本；
  - `tools.debt.add`：新增一条技术债（必填 `kind`/`severity`/`title`/`defect`/`consequence`，可选 `id`/`reason`/`trigger`/`plan`/`codeRefs`；未传 `id` 自动生成 `debt-N`）；
  - `tools.debt.update`：按 `id` 修改条目字段（不允许改 `id`）；
  - `tools.debt.remove`：按 `id` 删除条目。
- 插件原生契约工具（`ctx.tool.transform` 注册，命名空间 `contract`，基于 CodeGraph；4 个工具全部 `codemode: true`，不 pin；配合 `contract` skill 先 `search` 再调用）：
  - `tools.contract.scan`：按可选 `path` 列出 public/exported 但文档注释缺少 `@contract` 的公开/导出函数/方法候选（名称、签名、file:line），按需查漏；结构化 `output` 为 `{ path, count, truncated, candidates }`（未就绪为提示字符串），`content` 为对应文本；
  - `tools.contract.inspect`：按 `path` + 可选 `symbol`/`line` 检查声明的 `@contract` 状态、解析问题与跨文件调用线索，返回 `contract` / `contract-invalid` / `candidate` / `internal`；结构化 `output` 为 `{ path, count, truncated, symbols }`（未就绪为提示字符串），`content` 为对应文本；
  - `tools.contract.set`：给目标声明写入或更新 `@contract` 段（`kind` 为 `inbound`/`outbound`/`job`；`responseError` / `retryError` 映射对应字段；保留原注释说明，写后同步 CodeGraph）；
  - `tools.contract.remove`：删除目标声明文档注释里的 `@contract` 段，保留其他说明，写后同步 CodeGraph。
- 插件原生 CodeGraph 工具（`ctx.tool.transform` 注册，命名空间 `codegraph`，随项目启用/关闭注册或卸载；未就绪/未索引时返回明确提示；8 个工具全部 `codemode: true`，不 pin；配合 `codegraph` skill 先 `search` 再调用）：
  - 查询类：`tools.codegraph.explore`（源码、调用路径与影响范围）、`tools.codegraph.query`（符号搜索）、`tools.codegraph.node`（单符号源码与调用链）、`tools.codegraph.callers` / `tools.codegraph.callees`（精确调用方/被调用方，默认上限 200）、`tools.codegraph.impact`（修改影响面）。查询前先执行增量 `codegraph sync`，输出过滤 file 节点并压缩为紧凑列表。
  - 配置类：`tools.codegraph.config_get` 读取项目根 `codegraph.json`；`tools.codegraph.config_update` 修改 `extensions` / `includeIgnored` / `exclude` / `include`（`null` 删除字段，未知字段/非法类型校验失败不写入），写入后执行 `codegraph index` 重建索引；两个工具均声明结构化 `output`，`content` 为 JSON 文本。写工具声明权限动作 `canon.codegraph.config`，执行时再调用 `ctx.permission.assert`，用户拒绝则不写文件、不重建索引；不拦截 edit/write/shell 直接修改配置。
- `/canon none|lean|grill`：启用本项目并切换规则强度；`/canon off`：关闭本项目；`/canon` 报告当前状态。规则强度与开关一起持久化在当前项目的 OpenCode Store 记录（`{ enabled, mode }`），默认 `none`。
  - `none`（无）：不注入 Ponytail / Grill 规则，仅注入按当前模式生成的基础工具路由（plain 模式顶层内置 `read`/`grep`/`glob`/`edit`/`write`/`patch`；full Code Mode 使用 `execute` 内的 `tools.*` 与 `tools.shell` 搜索，遵循 OpenCode 官方隐藏 `glob`/`grep` 的行为）及按 `PATH` 动态检测到的可选 CLI 提示；skills、docs/plan/contract/codegraph 工具与项目视图面板照常可用，按需加载 skill。
  - `lean`（精简）：注入 Ponytail 核心规则——懒资深工程师、最小完整改动、先读调用方、安全红线、Bug fix 三态格式、技术债写入 `docs/TECH-DEBT.json` 清单。
  - `grill`（确认）：在 `lean` 基础上追加 Grill gate——每轮必须先对齐方案并等用户最新消息明确确认后才能动手；契约对齐并入 gate，`@contract` 细则在 `contract` skill；提问/顾虑/部分同意/追加要求都会使旧确认失效；AI 不得自行切换档位。
  - 显式 skill 优先：任何档位下用户显式调用 `grilling` / `grill-me` / `grill-with-docs` 时，本次任务按分轮追问执行（确认前不改文件），不改变持久档位。

### 桌面 GUI（`./gui-experimental`，OpenCode Desktop 2.7+）

- 侧栏「项目视图」面板（`+` 菜单 / 命令面板「项目视图：打开面板」/ `/docs [路径或标题]`）：
  - 关闭的项目只显示「工程脚手架已关闭」+ 单个「启用」按钮；启用后工具栏有「规则 · 无 / 精简 / 确认」菜单，可切换 `none / lean / grill` 或「关闭工程脚手架」。
  - 统一布局：左侧列表 + 右侧详情；每行右侧有「打开」按钮（固定宽度，不随标题裁剪），打开原生文件 tab。页签为文档 / 计划 / 资料 / 契约 / 技术债。
  - **文档**：读取当前项目 `docs/**/*.md` 内容文档（frontmatter `type` 为 7 类之一且 `title` 非空；`docs/AGENTS.md` 与 `docs/L2/assets/` 不进入列表）。
    - 左侧为 `docs/` 文件树：顶部有 `类型 [全部 (N) ▾]` 紧凑下拉（原生 `Menu.OpenAsync`，选项按 `doc-schema` 类型顺序列当前项目实际存在的类型与数量）；按真实目录层级展示文件夹与文档（默认展开，文件夹可收起/展开，工具栏最左的侧栏图标可整体折叠/展开左侧列表，拖动分隔条可调宽；顶层 `docs/flows/` 分组显示为「流程/」，与 `L1/`、`L2/` 并列）；文件节点显示标题与类型并可「打开」原生文件 tab；筛掉当前选中文档时清空选中。
    - 选中内容文档右侧显示该 Markdown 的 H1–H6 完整标题树：按层级缩进、可展开/收起（刷新后保留折叠状态）；点击标题进入原生文件 tab 的源码/文本视角并定位到该标题行（带 `startLine` 走 `Workspace.OpenFile`）；左侧「打开」按钮进入原生 Markdown 渲染预览（走 `Layout.OpenPanel("file:main", { instance })`，不强制源码模式）；用 `StoredPanels` 查询文件页签是否存在并记录本插件最近一次打开模式，连续从「打开」进入不会重建，只有该页签上次处于源码模式时才先 `Layout.ClosePanel` 再重开同一页签复位为预览；需要划词引用时在预览里使用原生「引用」/`⇧⌘L`。未选中时显示提示空态。
    - 实时刷新只轮询当前选中的文档：单击立即重读该文件；文档页签激活且已选中时每秒只读这一个 `.md`，内容未变不重渲染；切走页签或无选中时停止。
  - **计划**：全部为 Markdown，读取全局 `~/.opencode/plan/*.md`（按 `project` 归属当前工作区过滤）与工作区 `.scratch/**/*.md`，无筛选框、无格式徽标。点击（章节→源码定位行、打开→预览，与文档共用 `openFileInTab`）在右侧显示该 Markdown 的 H1–H6 可折叠标题树；点击标题进入原生文件 tab 的源码/文本视角并定位到该标题行（工作区内计划），点击「打开」按钮进入原生 Markdown 渲染预览（全局 `~/.opencode/plan` 计划因宿主限制只能预览）；右侧详情顶部有「删除」按钮，确认后删除当前计划文件（全局计划与 `.scratch` 计划均校验安全路径），清空选中并立即刷新列表；选中计划后每秒只读当前计划，点击时立即重读；仅列出当前项目计划，正文结构自由。
  - **资料**：独立页签，扫描当前工作区中非内容文档的 Markdown（`README.md`、`AGENTS.md`、`ENVIRONMENT.md` 等）与 env / properties / yml / yaml / json / Docker 配置文本文件；已出现在文档页签的内容文档不重复显示。顶部工具栏按 `全部 / md / env / properties / yml / yaml / json / docker / 过滤目录` 分类过滤（不显示数量；分类允许重叠，例如 `compose.yml` 同时属于 `yml` 与 `docker`；`docker` 匹配 `Dockerfile*`、`.dockerignore`、`Dockerfile.dockerignore`、`compose*.yml/yaml`、`docker-compose*.yml/yaml`）：`全部`与类型筛选不包含被忽略目录，菜单末尾「过滤目录」单独只展示被忽略目录（含嵌套在普通目录下的忽略目录，黄色 `status-warning` + 「已忽略」标记），用户逐个展开懒加载查看。右侧有「刷新资料」图标按钮手动刷新；资料列表不自动轮询。目录树只判断每个目录是否存在至少一个匹配资料（`find ... -print -quit` 命中即停），不预先枚举全部文件；没有资料的目录不显示，所有目录默认折叠、展开时才懒加载直接子项并探测子目录是否存在资料；`.git` / `.codegraph` 直接隐藏。右侧沿用详情模式：Markdown 显示 H1–H6 标题树并定位源码（选中后每秒重读标题），非 Markdown 显示文件信息与「打开」按钮进入原生文件 tab；左侧每行同样提供「打开」按钮。
  - **契约（代码注释标记）**：契约不再存 JSON/Markdown 文件，接口边界写在对应函数/方法的文档注释块中，由 CodeGraph `docstring` 索引扫描；`kind` 有 `inbound` / `outbound` / `job` 三种（`job` 用于内置定时触发入口）：
    ```ts
    /**
     * @contract
     * kind: inbound
     * component: api-server
     * module: knowledge
     * id: knowledge-routes
     * title: 知识库路由
     * response.error.format: 错误响应统一含 statusCode、code、kind、retryable、message、details
     * response.error.branch: 按 code / kind / statusCode / retryable 分支
     */
    ```
    - `inbound` / `job` 错误信息只能用 `response.error.*`（`job` 显示为“任务错误处理”），且不允许 `target`；`outbound` 可用 `target` 与 `retry.error.*`（错误分类/重试/退避/幂等/`Retry-After` 等）；字段为 `key: value` 行，`@contract` 后遇到第一个非 `key: value` 行结束；未知字段、方向错配、重复 component/module/id 在页面报标记问题。
    - 「契约」页签左侧按源码目录树展示（目录 → 文件 → 契约条目，单链目录压缩为一行如 `data-access/…/web/`、悬停显示完整路径，条目叶子第一行方法名 + `inbound` / `outbound` / `job` 标签、第二行契约标题，目录/文件可展开收起，默认全展开），顶部提供 `类型 [全部 (42) ▾]` 紧凑下拉（原生 `Menu.OpenAsync`，选项 `全部 (42)` / `Inbound (18)` / `Outbound (21)` / `Job (3)`，筛掉当前选中条目时清空右侧）；右侧用 `ui.embed` HTML/SVG 渲染：显示契约声明、单独的方法名、黑色加粗的「入参」「出参」标题及 CodeGraph `signature` 原始文本（不解析成表格）、file:line（点击打开源码）以及 `response.error.*` / `retry.error.*` 子信息；任意文本选中后弹出「引用」胶囊通过 `Composer.AttachQuote` 附加到输入框（source 为 `filePath:line#<短段名>`，如 `#params`；引用成功后自动清空选区并隐藏引用胶囊）。下方用 SVG + 节点卡片把 CodeGraph `calls` 实时画成调用拓扑图（Inbound / Job 入口为根向下展开，遇到 outbound 标记作为叶子；Outbound 出向函数为叶子向上展开调用方；同一函数只画一个节点、所有调用边保留，环/回边用虚线警示，默认最多 8 层 / 200 节点 / 1000 条边）；节点单击选中并显示「引用」按钮（source 为 `filePath:line#<节点名>`；引用成功后清空节点选中、高亮与引用按钮），双击打开源码，不显示「打开源码」按钮。不生成文件、不调用模型；仅识别带标记的代码、第三方/依赖库/未标记代码自动忽略。
    - CodeGraph 索引未就绪或同步失败时显示提示，不降级到自研解析器；列表不自动轮询；每次进入契约页签或点击左侧列表顶部的刷新按钮时重新同步并加载（后台 `codegraph sync`）。选中条目后右侧详情每秒刷新契约预览与调用拓扑（内容未变不重建 embed），不会触发列表扫描或 `codegraph sync`。契约刷新总耗时超过 2 秒即中止本次 UI 等待并显示错误（只做超时检测，不主动终止后台 `codegraph sync`，让同步自行完成；超时后不自动重试），同时把耗时、阶段与项目路径通过 RPC 注入当前会话上下文并自动唤醒 AI 一次，让 AI 分析根目录 `codegraph.json` 的排除/包含配置并给出方案；用户明确同意后才能调用 `tools.codegraph.config_update` 修改配置。源码契约过滤只以根 `codegraph.json` 的 `exclude`（加上 `node_modules`、`.git`、`target`、`dist`、`build`、`out` 兜底）为准，不再读取 `.gitignore`。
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
    - 右侧 `ui.embed` HTML 展示所有字段（缺必填/可选字段分别标注）与关联代码位置（点击打开源码）；任意文本选中后弹出「引用」胶囊，通过 `Composer.AttachQuote` 附加到输入框（source 为 `docs/TECH-DEBT.json#/items/<i>/<字段>`，label 为 `技术债`，成功后清空选区并隐藏胶囊）。
    - 页签直接读取 `docs/TECH-DEBT.json`（`Workspace.ReadFileAsync`；页签激活时每秒轮询整份清单，点击页签或条目立即重读，不监听目录），不扫描源码、不依赖 CodeGraph；`docs/TECH-DEBT.json` 不进入 7 类内容文档列表。
    - 记录规则：AI 故意留下已知上限/简化方案时在 `docs/TECH-DEBT.json` 的 `items` 新增条目（经 `debt` skill 用 `tools.debt.*` 读写，按技术债 schema 校验）；`trigger` 字段写何时必须回来处理。
  - **统一刷新**：不注册任何文件监听。切换页签时所有页签都重新加载对应数据（文档重载列表、计划重载、资料重新扫描、契约刷新、技术债重载）。文档 / 计划 / 技术债保持按当前页签互斥执行的每秒自动更新：文档页签每秒先扫描 `docs/**/*.md` 路径/mtime/size 检查列表变化（新增/删除/改名/修改时重载列表并刷新标题/类型，选中项已不存在时清空选中），无变化时只重读当前选中文档；计划页签每秒单飞扫描 `~/.opencode/plan/*.md` 与 `.scratch/**/*.md` 的路径/mtime 刷新列表，元数据变化或强制刷新时重载，选中计划文件不存在时清空选中并移除列表项，无变化时只重读当前选中计划；技术债每秒读整份 `docs/TECH-DEBT.json`；内容未变不重渲染、切走页签跳过；点击条目时立即重读。资料与契约的列表不自动轮询，只在进入页签或点击各自左侧顶部刷新按钮时刷新（资料刷新后选中项仍在当前树中时保留并重读选中 Markdown 标题；契约刷新超过 2 秒按上文超时通知 AI 流程处理）；右侧详情只要有选中项就每秒更新：资料选中 Markdown 每秒重读标题，契约选中条目每秒重查调用拓扑并刷新预览（不变不重建 embed）；资料目录全部按需懒加载。结果只存内存不落盘；文档/技术债/契约用 generation 丢弃过期结果，计划刷新用单飞防重入并在落盘前校验当前目录；计划列表在切到计划页签、聚焦或元数据变化时重载，文档列表在首次加载或元数据变化时重载。
- GUI 插件提供 `canon_open_doc` 打开项目视图面板定位文档/计划，`canon_open_topology({ component, entry?, function? })` 打开「契约」页签并定位契约条目；消息里的本地链接走 OpenCode 原生处理，不注册 `LinkHandler`；`tools.codegraph.explore` 由 server 插件提供（`src/codegraph-tools.js`），不依赖 GUI client MCP。
- GUI 申请三个 capability：`process`（读 workspace 外的 `~/.opencode/plan` 与 CodeGraph 状态、运行 `sqlite3`/`codegraph sync`/`codegraph explore`）、`server-rpc`（调用服务端 RPC `getState` / `setEnabled` / `setMode` 读写当前项目 Store 状态，`notifySlowContract` 上报慢刷新）与 `embeds`（技术债 / 契约 embed 渲染 `Embeds.CreateAsync` 与 `Embeds.Message` 引用回传）。

## 本地加载

在 `~/.config/opencode/opencode.json`：

```jsonc
{
  "plugins": ["/Users/yutao/IdeaProjects/opencode-canon"]
}
```

## 配置（可选）

项目状态存在 OpenCode 插件 Store（服务端 `ctx.storage`，key `project/<rootPath>`，值 `{ enabled, mode }`；缺失即关闭、默认模式 `none`）。不在项目内写配置文件，也不写 `$XDG_CONFIG_HOME/opencode/.scaffold-mode`；`/canon` 命令与 GUI 面板通过插件 RPC 读写同一份状态。

源码契约过滤只以项目根 `codegraph.json` 的 `exclude` 为准，并保留少量硬编码兜底目录（`node_modules`、`.git`、`target`、`dist`、`build`、`out`），不读取 `.gitignore`。契约刷新总耗时超过 2 秒会中止 UI 等待并通知 AI 分析配置，不主动终止后台同步；AI 需先说明原因与调整方案，取得用户同意后再用 `tools.codegraph.config_update` 修改配置并重建索引。排除目录配置（gitignore 风格，CodeGraph 索引与契约过滤共用）：

```json
{
  "exclude": ["legacy/**", "third_party/**", "**/generated/**"]
}
```

## 可选 CLI 与工具路由

规则注入在每次 `context` / `compaction` hook 时扫描当前进程 `PATH`（Node `fs`，不 spawn 子进程），仅对已安装的可选 CLI 追加提示；未安装则不提及，自动回退到对应模式的基础工具路由。

工具路由分三种模式（由 hook 的 `event.tools` 直接工具表判断；有 `execute` 且无直接 `read`/`shell` 即 full Code Mode，无 `execute` 为直接工具模式）：

- **plain Code Mode**（release 默认，`full_codemode` 关闭）：`read` / `grep` / `glob` / `edit` / `write` / `patch` / `shell` 是顶层直接工具；读/搜/编辑优先内置工具，结构化解析、匹配、批量替换、文件枚举等外部 CLI 以及 `-l` / 计数 / 管道 / 远程走 shell；`execute` 用于 `tools.codegraph.*` 等插件工具与多步编排。
- **full Code Mode**（`full_codemode` 开启，local/dev 默认或显式设置）：OpenCode 官方隐藏 `glob` / `grep` / `webfetch`，并将 `read` / `write` / `edit` / `patch` / `shell` / `websearch` pin 在 `execute` 的 Code Mode catalog；提示词改为在 `execute` 里调用 `tools.read` / `tools.edit` / `tools.write` / `tools.patch` / `tools.shell`，搜索与文件枚举走 `tools.shell`（已安装的 CLI）或 `tools.codegraph.*`，不调用 `grep` / `glob`；外部 CLI 统一通过 `tools.shell` 调用。
- **直接工具模式**（无 `execute` 的会话，如内置 `explore` 子代理或禁用 Code Mode 的自定义 agent）：只用当前可用的直接文件/搜索/编辑工具（无 `shell` 不提示 shell CLI，无编辑工具不提示写文件类 CLI），提示词不引导调用 `execute` / `tools.*` / `search`。

可选 CLI 列表：

- `ast-grep`：结构化代码匹配/重写
- `yq`：YAML/XML/TOML 等结构化数据
- `jq`：JSON 解析
- `rg`：shell 搜索（只列文件/计数/管道）
- `sd`：shell 简单字面/正则替换
- `fd`（兼容 Debian/Ubuntu 的 `fdfind`）：shell 路径/文件名枚举

安装方式（装到已在 OpenCode 进程 `PATH` 中的目录后，下一模型请求即生效；新增 PATH 目录需重启 OpenCode）：

- macOS / Linux（Homebrew）：`brew install ast-grep yq sd fd jq ripgrep`（`yq` 需为 mikefarah v4）
- Windows（winget）：`ast-grep.ast-grep`、`MikeFarah.yq`、`chmln.sd`、`sharkdp.fd`、`jqlang.jq`、`BurntSushi.ripgrep.MSVC`
- Windows（Scoop）：`scoop install main/ast-grep main/yq main/sd main/fd jq ripgrep`
- 通用方式：`npm install -g @ast-grep/cli`、`cargo install ast-grep --locked`、`go install github.com/mikefarah/yq/v4@latest`；也可从 GitHub Releases 下载平台二进制。
- Linux 注意：Debian/Ubuntu 的 `fd-find` 命令名是 `fdfind`；部分发行版 `apt` 的 `yq` 是 Python 版，语法不同，勿用。

## 来源与许可

- 规则提示词（`rules/craft.md` 与 `src/mode.js` 规则归一化）以及 `review` / `audit` / `debt` skill 蒸馏自 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)（MIT），改为独立命令 `/canon` 与 Store 持久化；`debt` 对齐本仓库 `docs/TECH-DEBT.json` 清单约定。
- `grilling` / `grill-me` / `grill-with-docs` fork 自 [mattpocock/skills](https://github.com/mattpocock/skills)（MIT），见 `skills/grilling/LICENSE`。
- 文档模板与领域模型模板取自同作者 workaide 项目的文档体系并做通用化；`agent-guide` 由 workaide 版本泛化（必检目录参数化）。
