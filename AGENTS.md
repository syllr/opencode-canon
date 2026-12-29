# opencode-scaffold

OpenCode 项目工程化脚手架插件（文档体系 + 工程规则档位 + 机械检查 + 桌面文档面板）。

- 结构：
  - `src/plugin.js`：server 入口（skills、`/docs-check`、`/scaffold`、context/compaction hook；按 `.opencode/scaffold.json` 的 `enabled` 门控并监听变化；启用时触发 CodeGraph 后台准备）。
  - `src/codegraph.js`：CodeGraph 1.5.0 固定版本管理——按平台下载并校验 SHA256 到 `~/.opencode/scaffold/codegraph/`（优先复用已有二进制），索引数据落 `~/.opencode/scaffold/codegraph/projects/<项目名-hash>/`，项目内只创建指向外部索引目录的 `.codegraph` 软链接并写入 git `info/exclude`；已有数据库只复用不重建，失败写项目级 `status.json`。
  - `src/project.js`：项目级开关（`enabled` 二态，只有 `true` 启用）。
  - `src/check/index.js`：纯 Node 文档检查核心（链接 / 锚点 / 反引号路径 / required / ownership）。
  - `src/mode.js`、`src/instructions.js`、`rules/craft.md`：规则档位持久化与注入。
  - `gui/`：Desktop 2.7 Psychoscript GUI 插件（`plugin.toml` 声明 `embeds` capability + CommonJS `init.js`/`meta.js`/`check.js`/`codegraph.js`/`doc-schema.js`/`doc-render.js`，另有历史遗留 `doc-specs.js`/`summary.js` 未接入面板），通过 `package.json` 的 `./gui-experimental` 导出；四个页签均为「左列表 + 右详情」：文档页签左侧为 `docs/` 文件树（只列 11 类合规模板 JSON 内容文档，隐藏 AGENTS.md/Markdown/assets；文件夹可展开/收起，文件行保留「打开」原生 tab 按钮），点击根 `docs/` 右侧显示静态文档总览（按 L1/L2/领域/数据模型/术语分组卡片，点击卡片进入 JSON 预览，无关系图、无箭头、无初始化/更新图按钮），点击 JSON 文件右侧为 `ui.embed` 渲染预览（页面任意文字选中出现纯文字「引用」胶囊，点击后调用原生 `Composer.AttachQuote` 把引用卡片加到主输入框（`source` 为 `docs/路径#/JSON pointer`，`label` 为文档文件名），点击卡片用宿主原生引用评论编辑器补评论；图节点/连线点击同样直接附加引用；计划右侧为 `ui.canvas` 金字塔式分层关系图（按链接层级分层、节点高亮与横向滚动）；契约：不生成任何 Markdown，通过 `gui/codegraph.js` 以 `sqlite3 -json` 只读查询 CodeGraph 索引；左侧为按工作区真实目录的懒加载可展开树（点目录展开直接子项，首次展开才查该层），右侧展示文件内类/接口/struct/函数/方法/字段/常量及接口成员，含可见性/导出标记、完整签名、文档注释、起止行与行数、参数、方法局部变量；符号卡片整块可点击打开源码对应行；带子项的容器左侧用独立 `▾ / ▸` 按钮收起/展开子项（默认展开，切换文件重置）；`declare module '...' { ... }` 按源码行范围归组为 `module` 容器，缺签名常量补源码声明行；首次打开契约页自动后台执行一次 `codegraph sync`，后续源码变化防抖 1.5 秒同步，不常驻 daemon；未就绪/同步失败直接显示错误，不降级自研解析器；另注册 AI 工具 `codegraph_explore`（`ctx.AddMcpTool`，不启动 CodeGraph MCP server）：先对当前项目 `sync` 再执行 `codegraph explore` 原样返回；文档检查左侧只列有问题的对象并按「文档 / 计划 / 源码」分组，右侧只列当前对象的全部问题（类别 + 行号 + 说明，点击打开并跳行），顶部一行显示上次刷新时间与问题数；计划目录 `~/.opencode/plan/*.md` 与 `.scratch/**/*.md` 纳入通用检查（链接/锚点/反引号路径/占位残留，不做文档类型模板检查）；检查由串行 Check Job 扫描并持久化到 `Store`；拓扑布局在后台加载完成后缓存，不在 render 中重算。
  - `skills/`：`project-docs`、`domain-modeling`、`agent-guide`、`grilling`/`grill-me`/`grill-with-docs`、`analyze-module-relations`（短 SKILL.md + `scripts/extract-relations.mjs` 候选关系提取）、`archify`（上游 tt-a1i/archify 3.5.0，Apache-2.0，见 `skills/archify/UPSTREAM.md`）及模板资产；内容文档模板为 `*.template.json`。
- 规则：
  - 档位提示词：`rules/craft.md` 与 `src/instructions.js` fallback 必须同步；所有档位改契约都先对齐，`grill` 每轮都需方案确认（用户 OK 仅限当轮），`full` 由 AI 判断是否对齐；两者的 CodeGraph 探索指引也需同步（结构/流程问题优先 `codegraph_explore`，不可用回退 Read/Grep）。
  - 不把 IDE/远端能力塞进本插件（那是 `opencode-idea`）。
  - 文档 JSON 类型与 schema 在 `gui/doc-schema.js`（校验）与 `gui/doc-render.js`（按 type 渲染 + 引用 bridge）；新增/调整类型时两处与 `docs/AGENTS.md` 文档规则同步，`docs/**/assets/**` 不进检查与 CodeGraph。
  - 中文优先；不自动 commit/push。
  - GUI 目前是 Psychoscript CommonJS（`gui/*.js`）；`node` 直接测试需放 `type: commonjs` 临时目录（包根是 `type: module`）。
  - OpenCode 加载 GUI 插件时单文件硬限制 2MiB、单目录 16MiB；不要往 `gui/` 里夹带 vendor 大文件（Mermaid/Markdown 解析器等），预览统一走原生文件 tab，视为失败。
  - 校验：`opencode plugin list` 确认本地插件被识别。
  - 来源：规则档位蒸馏自 DietrichGebert/ponytail（MIT）；模板源自 workaide 文档体系并通用化；grilling 系列 fork 自 mattpocock/skills（MIT）。
