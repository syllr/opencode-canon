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
  - `src/docs-tools.js`：通过 `ctx.tool.transform` 注册 `docs` 命名空间唯一工具 `tools.docs.list`（`codemode: true`，不 pin；配合 `project-docs` skill 先 `search` 再调用）；列出当前工作区 `docs/**/*.md` 中 frontmatter `type` 合法且 `title` 非空的内容文档（排除 `AGENTS.md`、`assets/`），不提供 read/write/patch。
  - `src/plan-tools.js`：通过 `ctx.tool.transform` 注册 `plan` 命名空间工具（`tools.plan.list` / `read` / `write` / `remove`，全部 `codemode: true`，不 pin；配合 `plan-*` skill 先 `search` 再调用）；仅操作 `~/.opencode/plan` 下 `project` 归属当前工作区的 Markdown 计划，校验 frontmatter `template` 与 `project`，不落盘失败。
  - `src/debt-tools.js`：通过 `ctx.tool.transform` 注册 `debt` 命名空间工具（`tools.debt.list` / `add` / `update` / `remove`，全部 `codemode: true`，不 pin；配合 `debt` skill 先 `search` 再调用）；操作当前工作区 `docs/TECH-DEBT.json`，写前用 `gui/debt-schema.js` 校验，支持按 `id` 更新/删除与缺省自动生成 `debt-N`。
  - `skills/`：内置 skills 清单与职责见 `skills/README.md`；`plan-*`/`debt`/`project-docs`/`flow-docs` skill 分别说明对应工具在未列出时先 `search` 再调用；内容文档模板在 `skills/project-docs/assets/*.template.md`、`skills/flow-docs/assets/flow.template.md` 与 `skills/domain-modeling/assets/{domain,glossary}.template.md`，计划模板为 `plan-add/assets/plan.template.md`；流程文档由 `flow-docs` 维护并在 `project-docs` 中委派；计划全部为 Markdown。
  - `src/constitution.js`：项目启用时把 `assets/constitution.md` 写入/刷新项目根 `AGENTS.md` 的受控区块（`<!-- opencode-canon:begin/end -->`；已有区块原位替换、块外内容不重排；`/canon off` 不删）；`assets/constitution.md` 是通用宪法模板，不含项目专属目录或路径链接。
  - `src/project.js`：OpenCode Store 项目状态读写（`ctx.storage` key `project/<rootPath>`，值 `{ enabled, mode }`，只有 `enabled: true` 启用）。
  - `src/rpc.js`：服务端 RPC 契约（`getState` / `setEnabled` / `setMode`），供 GUI 面板读写当前项目 Store 状态。
  - `src/plan-guidance.js`：项目启用时向 Plan agent 提示词追加 `plan-*` skills 指引，关闭/卸载时移除。
  - `src/mode.js`、`src/instructions.js`、`rules/craft.md`：规则强度归一化与注入（`none` 无 / `lean` 精简 / `grill` 确认，默认 `none`）；`src/instructions.js` 统一生成工具路由块，路由为正向默认工具矩阵：文本搜索优先 `rg`、YAML/XML/TOML 数据解析优先 `yq`、JSON 数据解析优先 `jq`，源码正文与单文件精确小改保留 `read`/`edit`（CLI 缺失时可回退系统命令或其他可用工具）；分 plain / full Code Mode / 直接工具三套（plain 顶层 `read`/`grep`/`glob`/`edit`/`write`/`patch`/`shell`，`execute` 调插件工具；full 按 OpenCode 官方行为隐藏 `glob`/`grep`/`webfetch`，用 `execute` 内的 `tools.read`/`tools.edit`/`tools.write`/`tools.patch`/`tools.shell`，搜索/解析优先走 `tools.shell`；无 `execute` 的会话如 `explore` 子代理只用当前可用的直接工具，不提示 `execute`/`tools.*`/`search`）；按 `PATH` 检测动态追加可选 CLI（`yq`/`jq`/`rg`）提示；三档都注入基础工具路由与当前可用 CLI 提示，`lean` 注入 Ponytail 核心规则，`grill` 另加 Grill gate；`rules/craft.md` 只保留模式规则。
  - `gui/`：Desktop 2.7 Psychoscript GUI 插件（`plugin.toml` capability `process` / `server-rpc` / `embeds` + CommonJS `init.js`/`meta.js`/`flow-tree.js`/`path-utils.js`/各 `*-schema.js`/`*-render.js`/`scan-ignore.js`），通过 `Server.RpcAsync` 调用服务端 RPC 读写当前项目 Store 状态；四个页签（文档/计划/资料/技术债）均为「左列表 + 右列表详情」；面板只展示 Markdown H1–H6 标题树并跳原生文件 tab，不自定义文档/计划 embed；文档树顶层 `docs/flows/` 分组显示为「流程/」，其内按流程目录树渲染（隐藏 `children/` 与流程目录中间层），根流程按目录路径排序，子流程按父流程正文 `子流程：` 引用的步骤编号（如 `1.1`、`1.2`）排序并显示「编号 + 短标题」，支持多层折叠；「资料」页签按后缀分类过滤（末尾「过滤目录」单独展示忽略目录），只显示确有当前类型资料的目录，目录只做存在性探测（命中即停）、全部默认折叠并按需懒加载，忽略目录用黄色 + 「已忽略」标记；打开/预览/源码定位与刷新行为（所有页签进入即重载列表；文档/计划/技术债列表每秒自动更新，资料列表不自动轮询、仅进入页签与左侧刷新按钮手动刷新；所有页签右侧详情选中后每秒更新）统一见 `README.md`「项目视图面板」。
- 规则：
  - 插件工具返回结构化 JSON 时必须声明 `output` Schema 并返回 `{ output, content: string }`（`content` 保持展示文本）：Code Mode 使用结构化 `output`，直接调用展示 `content`；仅返回文本的工具不声明 `output`。
  - 规则提示词：`rules/craft.md` 与 `src/instructions.js` fallback 必须同步；基础工具路由块只在 `src/instructions.js` 维护，`rules/craft.md` 不复制；三档强度 `none`（基础工具路由 + 已安装 CLI 提示）/ `lean`（Ponytail 核心：最小完整改动、Bug fix 三态、技术债写入 `docs/TECH-DEBT.json`）/ `grill`（`lean` + 每轮方案确认 gate，契约对齐并入 gate）；`isFullCodeModeTools(event.tools)` 按直接工具表判断 full Code Mode（有 `execute` 且无直接 `read`/`shell`），无 `execute` 时传 `directOnly: true` 及直接工具表的 `hasShell` 选择直接工具路由块并按能力裁剪 CLI 提示；`getScaffoldInstructions(mode, available, { fullCodeMode, directOnly, hasShell })` 选择对应路由块；可选 CLI 提示在每次 `context`/`compaction` hook 由 `detectCliTools()` 扫 `PATH` 生成，未安装不注入，安装/卸载后下一次模型请求生效（新增 PATH 目录需重启刷新进程 PATH）；`debt` skill 与 `gui/debt-schema.js` 的清单字段约定同步；技术债清单不得替代校验/错误处理/安全/无障碍/用户明确要求。
  - 不把 IDE/远端能力塞进本插件（那是 `opencode-idea`）。
  - 文档为 Markdown：`gui/doc-schema.js` 只校验 frontmatter `type`/`title`（7 类）；面板右侧只显示 H1–H6 标题树并跳转原生文件，不自定义渲染文档；计划同样只认 Markdown frontmatter `template`/`project` 并显示标题树，无 JSON 计划与 embed 渲染；技术债清单 schema 在 `gui/debt-schema.js`，技术债 embed HTML 渲染在 `gui/debt-render.js`（技术债页签只读 `docs/TECH-DEBT.json`；`tools.debt.*` 负责增删改查）；资料页签黑名单目录来自 `scanIgnore.DEFAULT_IGNORE_DIRS` + `.workdesk-test` + 嵌套 Git 仓库，隐藏 `.git`；调整时同步 schema、渲染器、skill 与文档。
  - 中文优先；不自动 commit/push。
  - GUI 目前是 Psychoscript CommonJS（`gui/*.js`）；`node` 直接测试需放 `type: commonjs` 临时目录（包根是 `type: module`）；`task.spawn` 只接受函数（如 `task.spawn(() => fn())` / `task.spawn(async () => {})`），传 Promise 会抛 `task.spawn needs a function` 并中断轮询链。
  - OpenCode 加载 GUI 插件时单文件硬限制 2MiB、单目录 16MiB；不要往 `gui/` 里夹带 vendor 大文件（Mermaid/Markdown 解析器等），预览统一走原生文件 tab，视为失败。
  - 校验：`opencode plugin list` 确认本地插件被识别。
  - 来源：规则提示词与 `review`/`audit`/`debt` skill 蒸馏自 DietrichGebert/ponytail（MIT）；模板源自 workaide 文档体系并通用化；grilling 系列 fork 自 mattpocock/skills（MIT）。
