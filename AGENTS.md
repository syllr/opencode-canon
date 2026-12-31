# opencode-canon

OpenCode 项目工程化脚手架插件（文档体系 + 工程规则强度 + 插件原生工具 + 桌面项目视图面板）。

- 结构：
  - `src/plugin.js`：server 入口（skills、`/canon`、插件原生工具注册、RPC 注册、context/compaction hook；按 OpenCode Store 中当前项目的 `{ enabled, mode }` 门控；启用时触发 CodeGraph 后台准备）。
  - `src/docs-tools.js`：通过 `ctx.tool.transform` 注册 `docs` 命名空间唯一工具 `tools.docs.list`（`codemode: { pinned: true }` 常驻 Code Mode catalog）；列出当前工作区 `docs/**/*.md` 中 frontmatter `type` 合法且 `title` 非空的内容文档（排除 `AGENTS.md`、`assets/`），不提供 read/write/patch。
  - `src/plan-tools.js`：通过 `ctx.tool.transform` 注册 `plan` 命名空间工具（`tools.plan.list` / `read` / `write` / `remove`，全部 `codemode: { pinned: true }` 常驻 Code Mode catalog）；仅操作 `~/.opencode/plan` 下 `project` 归属当前工作区的 Markdown 计划，校验 frontmatter `template` 与 `project`，不落盘失败。
  - `src/debt-tools.js`：通过 `ctx.tool.transform` 注册 `debt` 命名空间工具（`tools.debt.list` / `add` / `update` / `remove`，全部 `codemode: { pinned: true }` 常驻 Code Mode catalog）；操作当前工作区 `docs/TECH-DEBT.json`，写前用 `gui/debt-schema.js` 校验，支持按 `id` 更新/删除与缺省自动生成 `debt-N`。
  - `src/contract-tools.js`：通过 `ctx.tool.transform` 注册 `contract` 命名空间工具（`tools.contract.scan` / `inspect` / `set` / `remove`，全部 `codemode: { pinned: true }` 常驻 Code Mode catalog）；基于 CodeGraph 查询 public/exported 候选与符号契约状态/调用线索（`inspect`），`set`/`remove` 修改目标声明文档注释里的 `@contract` 段并保留原说明，写后同步 CodeGraph；支持 `/** */` 文档注释与 Go `//` 行注释。
  - `src/codegraph-tools.js`：通过 `ctx.tool.transform` 注册 CodeGraph 工具集（`explore`/`query`/`node`/`callers`/`callees`/`impact`/`config_get`/`config_update`，全部 `codemode: { pinned: true }` 常驻 Code Mode catalog）；查询类先 `sync`，输出过滤 file 节点并压缩为紧凑列表；`callers/callees` 默认 limit 200；`config_update` 校验 `codegraph.json` 的 `extensions/includeIgnored/exclude/include`（null 删除、未知字段/非法类型不写入、保留现有未知字段），写前要求用户权限 `canon.codegraph.config`（工具权限选项 + `ctx.permission.assert`），写后重建索引；不拦截 edit/write/shell 直接改配置；随项目启用/关闭注册或卸载，不依赖 GUI client MCP。
  - `src/codegraph.js`：CodeGraph 1.5.0 固定版本管理——按平台下载并校验 SHA256 到 `~/.opencode/canon/codegraph/`（只复用受管路径或已有 `.omo` 安装的二进制，不从 PATH 任意发现），索引数据落 `~/.opencode/canon/codegraph/projects/<项目名-hash>/`，项目内只创建指向外部索引目录的 `.codegraph` 软链接并写入 git `info/exclude`；已有数据库只复用不重建，失败写项目级 `status.json`。
  - 插件工具注册入口（`docs/plan/debt/contract/codegraph`）用 `@contract` 标记插件与宿主边界；`codegraph-tools.js` 另用 outbound 标记 CodeGraph CLI 调用。
  - `src/constitution.js`：项目启用时把 `assets/constitution.md` 写入/刷新项目根 `AGENTS.md` 的受控区块（`<!-- opencode-canon:begin/end -->`；已有区块原位替换、块外内容不重排；`/canon off` 不删）；`assets/constitution.md` 是通用宪法模板，不含项目专属目录或路径链接。
  - `src/project.js`：OpenCode Store 项目状态读写（`ctx.storage` key `project/<rootPath>`，值 `{ enabled, mode }`，只有 `enabled: true` 启用）。
  - `src/rpc.js`：服务端 RPC 契约（`getState` / `setEnabled` / `setMode` / `notifySlowContract`），供 GUI 面板读写当前项目 Store 状态，并在契约刷新超过 2 秒时向当前会话注入诊断消息并唤醒 AI 分析 `codegraph.json`。
  - `src/plan-guidance.js`：项目启用时向 Plan agent 提示词追加 `plan-*` skills 指引，关闭/卸载时移除。
  - `src/mode.js`、`src/instructions.js`、`rules/craft.md`：规则强度归一化与注入（`none` 无 / `lean` 精简 / `grill` 确认，默认 `none`；三档都注入一行 CodeGraph 工具路由提示，`lean` 注入 Ponytail 核心规则，`grill` 另加 Grill gate）。
  - `gui/`：Desktop 2.7 Psychoscript GUI 插件（`plugin.toml` capability `process` / `server-rpc` / `embeds` + CommonJS `init.js`/`meta.js`/各 `*-schema.js`/`*-render.js`/`scan-ignore.js`），通过 `Server.RpcAsync` 调用服务端 RPC 读写当前项目 Store 状态；五个页签（文档/计划/资料/契约/技术债）均为「左列表 + 右列表详情」；面板只展示 Markdown H1–H6 标题树并跳原生文件 tab，不自定义文档/计划 embed；「资料」页签按后缀分类过滤（末尾「过滤目录」单独展示忽略目录），只显示确有当前类型资料的目录，目录只做存在性探测（命中即停）、全部默认折叠并按需懒加载，忽略目录用黄色 + 「已忽略」标记；打开/预览/源码定位与刷新行为（所有页签进入即重载列表；文档/计划/技术债列表每秒自动更新，资料/契约列表不自动轮询、仅进入页签与左侧刷新按钮手动刷新；所有页签右侧详情选中后每秒更新，契约刷新超过 2 秒仅中止 UI 等待并通知 AI、不主动终止后台 sync）统一见 `README.md`「项目视图面板」。
  - `skills/`：内置 skills 清单与职责见 `skills/README.md`；内容文档模板在 `skills/project-docs/assets/*.template.md` 与 `skills/domain-modeling/assets/{domain,glossary}.template.md`，计划模板为 `plan-add/assets/plan.template.md`；计划全部为 Markdown。

- 规则：
  - 插件工具返回结构化 JSON 时必须声明 `output` Schema 并返回 `{ output, content: string }`（`content` 保持展示文本）：Code Mode 使用结构化 `output`，直接调用展示 `content`；仅返回文本的工具不声明 `output`。
  - 规则提示词：`rules/craft.md` 与 `src/instructions.js` fallback 必须同步；三档强度 `none`（仅一行 CodeGraph 工具路由提示）/ `lean`（Ponytail 核心：最小完整改动、Bug fix 三态、技术债写入 `docs/TECH-DEBT.json`）/ `grill`（`lean` + 每轮方案确认 gate，契约对齐并入 gate，`@contract` 细则在 `contract` skill）；`debt` skill 与 `gui/debt-schema.js` 的清单字段约定同步；`codegraph` 工具集（含 `tools.codegraph.explore` 与配置读写工具，全部 pinned）由 server 插件提供并随项目开关注册/卸载，三档提示词都带最小路由提示；技术债清单不得替代校验/错误处理/安全/无障碍/用户明确要求。
  - 不把 IDE/远端能力塞进本插件（那是 `opencode-idea`）。
  - 文档为 Markdown：`gui/doc-schema.js` 只校验 frontmatter `type`/`title`（7 类）；面板右侧只显示 H1–H6 标题树并跳转原生文件，不自定义渲染文档；计划同样只认 Markdown frontmatter `template`/`project` 并显示标题树，无 JSON 计划与 embed 渲染；契约标记解析在 `gui/contract-schema.js`，契约与调用拓扑 CodeGraph 查询在 `gui/codegraph.js`，契约 embed HTML/SVG 渲染在 `gui/contract-render.js`；技术债清单 schema 在 `gui/debt-schema.js`，技术债 embed HTML 渲染在 `gui/debt-render.js`（技术债页签只读 `docs/TECH-DEBT.json`；`tools.debt.*` 负责增删改查）；源码契约过滤（`node_modules`/`.git`/`target`/`dist`/`build`/`out` 兜底 + 根 `codegraph.json` 的 `exclude`，不读 `.gitignore`）在 `gui/scan-ignore.js`，契约索引过滤与调用拓扑节点过滤共用；资料页签黑名单目录来自 `scanIgnore.DEFAULT_IGNORE_DIRS` + `.workdesk-test` + 嵌套 Git 仓库，隐藏 `.git`/`.codegraph`；调整时同步 schema、渲染器、skill 与文档。
  - 中文优先；不自动 commit/push。
  - GUI 目前是 Psychoscript CommonJS（`gui/*.js`）；`node` 直接测试需放 `type: commonjs` 临时目录（包根是 `type: module`）；`task.spawn` 只接受函数（如 `task.spawn(() => fn())` / `task.spawn(async () => {})`），传 Promise 会抛 `task.spawn needs a function` 并中断轮询链。
  - OpenCode 加载 GUI 插件时单文件硬限制 2MiB、单目录 16MiB；不要往 `gui/` 里夹带 vendor 大文件（Mermaid/Markdown 解析器等），预览统一走原生文件 tab，视为失败。
  - 校验：`opencode plugin list` 确认本地插件被识别。
  - 来源：规则提示词与 `review`/`audit`/`debt` skill 蒸馏自 DietrichGebert/ponytail（MIT）；模板源自 workaide 文档体系并通用化；grilling 系列 fork 自 mattpocock/skills（MIT）。
