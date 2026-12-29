# opencode-scaffold

OpenCode 项目工程化脚手架插件：文档体系、工程规则档位、机械检查与桌面文档面板。

## 功能

### 服务端（skills / commands / hooks）

- 内置 skills（仅项目启用时注册）：
  - `project-docs`：文档体系入口，维护 `docs/L1` 业务、`docs/L2` 架构与数据模型、对齐；模板在 `skills/project-docs/assets/`。
  - `domain-modeling`：维护 `DOMAIN-MAP.json` / `DOMAIN.json`、`GLOSSARY.json`、`docs/adr/`；模板在 `skills/domain-modeling/assets/`。
  - `archify`：复杂关系图 skill（tt-a1i/archify 3.5.0，Apache-2.0），产物放 `docs/L2/assets/`。
  - `agent-guide`：维护子目录 `AGENTS.md`，附通用 `check-agents.mjs`（必检目录参数化）。
  - `grilling` / `grill-me` / `grill-with-docs`：分轮追问方法、手动追问入口与「追问 + 领域文档落盘」组合（上游 mattpocock/skills，MIT，已蒸馏）。
  - `analyze-module-relations`：轻量 Skill（短说明 + `scripts/extract-relations.mjs` 确定性提取候选），分析同层 DDD 关系（模块 `依赖 / share / export / contract`；数据模型 `依赖 / 引用`）并更新 `docs/L2/DOMAIN-MAP.json` 的 `moduleRelations` 与 `docs/L2/DATA-MODEL-MAP.json` 的数据模型关系（脚本附带 `schema.prisma @relation` 候选）；由 AI 在修改模块/领域文档后调用（文档面板不再提供图与更新按钮）。
- 项目开关持久化在项目根 `.opencode/scaffold.json` 的 `enabled` 字段：只有 `enabled: true` 视为启用；文件缺失、字段缺失或 `enabled: false` 都视为关闭。关闭后不加载 skills、不注册 `/docs-check`、不注入规则、不运行检查。启用时后台准备 CodeGraph（固定 1.5.0，首次下载并校验 SHA256 到 `~/.opencode/scaffold/codegraph/`，项目索引建在外部缓存目录并通过项目内被忽略的 `.codegraph` 软链接访问）。
- `/scaffold lite|full|grill`：启用本项目并切换规则档位；`/scaffold off`：关闭本项目；`/scaffold default <level>` 保存默认档位。档位持久化在 `$XDG_CONFIG_HOME/opencode/.scaffold-mode`（默认 `~/.config/opencode/.scaffold-mode`），`ultra` 兼容映射为 `grill`。
  - 所有档位统一硬规则：改契约（公共接口/API、命令与工具协议、事件或回调签名、数据结构/字段、文件或配置格式、跨模块共享行为约定等）必须先向用户对齐并等待确认；用户回复的 OK 只确认当轮给出的具体方案，不是整个会话的长期授权。
  - `lite`：明确需求直接做最小完整改动，不先问方案；改契约例外。
  - `full`（默认）：由 AI 自行判断是否需要先对齐——需求明确且不改契约直接做，需求模糊、有多方案取舍或改契约时先给方案确认；多文件本身不触发确认。
  - 显式 skill 优先：任何档位下用户显式调用 `grilling` / `grill-me` / `grill-with-docs` 时，本次任务按分轮追问执行（确认前不改文件），不改变持久档位。
  - `grill`：每一轮都必须先给完整方案并结束本轮，等用户下一条明确确认后才允许改文件/配置或跑修改性命令；方案输出后不能同轮继续执行；用户追加要求、只回答部分问题或只对子项说 ok 时旧确认失效，实现中发现偏离也停下重新对齐；提问/顾虑消息只讨论不动手；AI 不得自行切换档位。
- `/docs-check [file]`：显式运行同一套 checker（坏链接 / 坏锚点 / 反引号路径引用 / required / ownership），可只查单个文件。

### 桌面 GUI（`./gui-experimental`，OpenCode Desktop 2.7+）

- 侧栏「文档」面板（`+` 菜单 / 命令面板「文档：打开文档与计划」/ `/docs [路径或标题]`）：
  - 关闭的项目只显示「工程脚手架已关闭」+ 单个「启用」按钮；启用后工具栏有「规则 · <档位>」菜单，可切换 `lite / full / grill` 或「关闭工程脚手架」。
  - 统一布局：左侧列表 + 右侧文档详情；每行右侧有「打开」按钮（固定宽度，不随标题裁剪），打开原生文件 tab（可多开，Markdown/Mermaid 与选中引用/评论走内置 files viewer）。
  - **文档**：读取当前项目 `docs/**` 的结构化 JSON 内容文档（仅展示 11 种已定义 `type` 的 `.json`；`docs/AGENTS.md`、其他 Markdown 与 `docs/L2/assets/` 不进入列表），支持筛选。
    - 左侧为 `docs/` 文件树：按真实目录层级展示文件夹与文档（默认展开，文件夹可收起/展开；文件节点显示标题与类型并可「打开」原生文件 tab）；点击根 `docs/` 节点右侧显示静态「文档总览」，不再有单独的总览入口。
    - 右侧文档总览按 L1 业务 / L2 架构与地图 / 领域模型 / 数据模型 / 统一术语分组展示文档卡片，点击卡片进入对应预览；不画关系线、箭头或图例，也没有初始化/更新图按钮。
    - 选中内容文档右侧进入 JSON 渲染预览（`ui.embed`，HTML 由 `gui/doc-render.js` 按 11 种类型生成）；预览按类型展示术语搜索、能力看板、角色旅程、技术选型、契约页（CodeGraph 解析入口函数符号与调用链、outbound `target` 跨组件连线，未就绪降级提示）等，每个块/条目带稳定 `data-block-key` 与 JSON pointer。
    - 文档页面任意可选文字（含标题、说明、表格、图内文字）选中后显示纯文字「引用」胶囊；点击后调用原生 `Composer.AttachQuote` 把引用卡片加到主输入框（`source` 为 `docs/路径#/JSON/pointer`，`label` 为文档文件名）；点击主输入框中的引用卡片即可用宿主原生引用评论编辑器补评论/修改，模型收到原生 `From 来源:\n> 引用` 与评论；archify 图节点/连线点击同样直接附加引用。图资产来自 `docs/L2/assets/` 的 archify 压缩 SVG 侧车，浏览器解压后内联渲染。
    - 计划页签保留 `ui.canvas` 分层计划关系图；文档页签不再渲染关系图。
  - **计划**：读取 `~/.opencode/plan/*.md` 与工作区 `.scratch/**/*.md`，显示标题、路径与 checkbox 进度；右侧只显示分层计划关系图（按计划间 Markdown 链接的父 → 子层级分层，缺失目标单独一层、红色虚线 ghost），计划图独立于文档总览。
  - **契约**：不生成 `CONTRACTS.md` 或任何契约文档，直接读取 CodeGraph 1.5.0 的本地索引（`gui/codegraph.js` 用 `sqlite3 -json` 只读查询，不常驻 daemon）。打开页签后在后台确保 CodeGraph 就绪：二进制与索引存在用户缓存 `~/.opencode/scaffold/codegraph/`，项目内只保留被 git `info/exclude` 忽略的 `.codegraph` 软链接；已有数据库复用并在每次打开页签时执行一次 `codegraph sync`，之后源码变化防抖 1.5 秒同步。左侧为按工作区真实目录的懒加载可展开树（点目录展开/收起直接子项，首次展开才查询该层）；右侧展示文件内类/接口/struct/函数/方法/字段/常量及接口成员，包含可见性/导出标记、签名、文档注释、起止行与行数、参数、方法局部变量；整张符号卡片可点击打开源文件对应行；带子项的容器左侧有 `▾ / ▸` 按钮可收起/展开子项（默认展开，切换文件重置）；`declare module '...' { ... }` 按源码行范围归组为 `module` 容器（含空模块），缺签名的常量补源码声明行。索引未就绪或同步失败直接显示错误，不降级到自研解析器。
  - **CodeGraph AI 工具**：插件通过 `ctx.AddMcpTool` 注册一个 AI 工具 `codegraph_explore`（不启动 CodeGraph MCP server、无 daemon、不改 OpenCode 全局配置）。模型调用时先对当前项目执行增量 `codegraph sync`，再执行 `codegraph explore <query>`，原样返回源码、调用路径与影响范围；未就绪/未索引时返回明确提示。系统规则（`rules/craft.md` 与 `src/instructions.js`）引导 AI 在代码结构/调用流程问题上优先使用该工具，不可用时回退 Read/Grep。
  - **文档检查**：一个串行 Check Job 扫描 `config.docs` 匹配的文档、计划文件（`~/.opencode/plan/*.md`、`.scratch/**/*.md`，仅通用检查）与源码技术债，产出统一 report 并用插件 `Store` 按项目目录持久化；左侧只列有问题的对象，按「文档 / 计划 / 源码」分组（标题/路径 + 问题数）；点击对象后右侧顶部一行「上次刷新时间 · 共 N 项」，下面只列当前对象的全部问题（类别 + 行号 + 说明），每条点击打开文件并跳到对应行。
    - 触发：文档目录变化防抖 1 秒刷新 + 每 60 秒全量刷新（覆盖技术债等代码侧扫描）+ 手动刷新；运行中只置 pending，不并发。
    - 结构检查：`DOMAIN-MAP` ↔ 域文档 / 数据模型双向覆盖、模板必填章节、模板占位残留。
    - 技术债：按 ponytail 约定扫描 `shortcut:` / `ponytail:` 注释，输出 `ceiling` / `upgrade`，缺升级触发标 `no-trigger`。
- `LinkHandler`：消息里的 `docs/**`、`.opencode/plan/**`、`.scratch/**` Markdown/HTML 链接直接打开对应原生文件 tab。
- AI 工具 `scaffold_open_doc`：让 AI 直接打开指定路径的原生文件 tab；`codegraph_explore`：让 AI 直接用 CodeGraph 探索代码结构、调用路径与影响范围。
- GUI 申请四个 capability：`process`（读 workspace 外的 `~/.opencode/plan` 与 CodeGraph 状态、运行 `sqlite3`/`codegraph sync`/`codegraph explore`、git grep 技术债扫描与规则档位读写）、`workspace-write`（GUI 引导页写 `.opencode/scaffold.json`、摘要缓存 `.opencode/scaffold/summaries/`）、`server-write`（AI 摘要调用 OpenCode 会话的 `/api/session/:id/generate`）与 `embeds`（文档 JSON 渲染预览 `Embeds.CreateAsync` 与 `Embeds.Message` 引用回传）。首次启用会弹信任确认；插件文件变化后可能再次确认。

## 本地加载

在 `~/.config/opencode/opencode.json`：

```jsonc
{
  "plugins": ["/Users/yutao/IdeaProjects/opencode-scaffold"]
}
```

## 配置（可选）

项目根 `.opencode/scaffold.json`（兼容旧名 `.opencode/docs-guard.json`；只有 `enabled: true` 才启用，缺省或缺失文件均为关闭）：

```json
{
  "enabled": true,
  "docs": ["docs/**/*.json", "docs/**/*.md", "GLOSSARY.json", "GLOSSARY.md"],
  "pathPrefixes": ["docs/", "src/"],
  "required": ["docs/AGENTS.md"],
  "ownership": { "src/**": ["docs/**"] },
  "ignore": ["docs/**/assets/**"]
}
```

## 来源与许可

- 规则档位（`rules/craft.md` 与 `src/mode.js` 持久化机制）蒸馏自 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)（MIT），改为独立命令 `/scaffold`、独立配置路径与持久化 flag。
- 画图 skill 复制并蒸馏自 [tt-a1i/archify](https://github.com/tt-a1i/archify) 3.5.0（Apache-2.0），见 `skills/archify/UPSTREAM.md` 与同目录 LICENSE/NOTICE。
- `grilling` / `grill-me` / `grill-with-docs` fork 自 [mattpocock/skills](https://github.com/mattpocock/skills)（MIT），见 `skills/grilling/LICENSE`。
- 文档模板与领域模型模板取自同作者 workaide 项目的文档体系并做通用化；`agent-guide` 由 workaide 版本泛化（必检目录参数化）。
