---
name: flow-docs
description: "维护 docs/flows/** 下的流程文档（type: flow）：新建流程、编辑流程、拆分/合并子流程、对齐流程文档时用。流程主流程只写业务步骤，子流程按真实应用/基础设施画小型时序图，复杂子流程拆成 children/ 下的独立原子文档并由父流程单向引用。模板在 flow-docs/assets/flow.template.md。"
---

# flow-docs — 流程文档

## 定位

管辖 `docs/flows/**/*.md`（`type: flow`）。流程独立于 L1 → L2 链，可引用 L1/L2 文档；与角色旅程的用户视角互补，不重复写角色流程。

- 模板：先读 `assets/flow.template.md`，不要凭记忆写结构；frontmatter 必填 `type`、`title`、`description`（一句话说明流程覆盖什么），正文不再重复首句摘要。
- 工具：先用 `tools.context.index` 取精简导航索引，再用 `tools.flow.list` / `tools.flow.get` 读取流程树与文档（`get` 遇格式非法抛错）；写入用 `tools.flow.write` 提交完整候选稿（校验失败抛错不落盘），需要时可用 `tools.flow.create_subflow` / `move` / `rename` 等结构化操作；`issues` 清零才算完成；仍有既有非法文档才用底层文本工具修复并复验；仍不理解再读 L1/L2。
- 文件名与目录：
  - 每个流程一个目录：`docs/flows/<流程名>/<流程名>.md`
  - 子流程放在父流程目录的 `children/` 下，递归同样结构：
    `docs/flows/<父流程>/children/<子流程>/<子流程>.md`
  - 子流程目录下可以继续建 `children/`，支持父 → 子 → 孙任意层级。
- 标题：`frontmatter` 的 `title` 与正文 H1 都写 `{场景} · {流程名}`，子流程单独打开时也必须带场景，避免重名；父流程里的引用文字可以用短标题。

## 文档结构

- 文档标题 H1；`# 入口`、`# 主流程` 也是 H1。
- `# 主流程`：
  - 一张 Mermaid `flowchart TD` 概览图，只画用户可见业务步骤，从上到下，不出现内部组件。
  - 主步骤用 H2 编号：`## 1. {短标题}`；标题下用普通段落写用户可见结果（不加粗）。
  - 步骤下方需要展开内部逻辑时用：
    ```html
    <details>
    <summary><strong>展开：{子流程短标题}</strong></summary>
    ...
    </details>
    ```
- 子流程：
  - 内联子流程在 `<details>` 内用 H3 编号（如 `### 1.1 {短标题}`）+ 一句话说明 + 小型 Mermaid `sequenceDiagram`。
  - participant 只能取自 `docs/L2/architecture/architecture.md`：「应用划分」中列出的应用，或「基础设施」表中列出的依赖；不得把类、路由、内部 service、工具、模块当 participant，它们写在所属应用的自调用/消息说明里。
  - 画图前先读架构文档的应用划分与基础设施清单，建立 participant 白名单；流程图里出现的每个 participant 都必须能在白名单中找到。
  - 若流程需要某个架构文档中没有的组件，不得在流程里自造名字：先核对代码中是否真实存在对应的应用、进程或存储；确认存在后，把补齐 `docs/L2/architecture/architecture.md` 的「应用划分」或「基础设施」作为前置需求交给 `project-docs` 处理，架构文档补齐后再更新流程文档。流程与架构不一致时以架构文档为准，先修架构文档再改流程。
  - 一张时序图控制在约 4～6 个 participant、不超过约 8 条消息；需要表达失败分支时用 `alt/else`。
  - 单组件内部流程不画图，改用简短列表。
- 复杂子流程拆分为独立文档：
  - 父流程对应小节只保留一句输入/输出说明和引用行，不复制子流程正文/图；子流程文档里不写父流程信息、不链回父流程。
  - 引用使用相对路径：`子流程：[短标题](./children/<子流程名>/<子流程名>.md)`。
  - 父流程里每个子流程引用放在带编号的标题下（如 `### 1.1 测试连接`、`### 1.2 审批与保存`）；文档树的流程分组按这些编号和引用顺序排序，并显示「编号 + 短标题」。没有编号的按引用出现顺序；未被引用的按路径/标题兜底。
  - 根流程没有父流程编号，文档树按流程目录路径排序。

## 生成与更新工作流

1. 先调用 `tools.context.index` 与 `tools.flow.list` 看导航索引、流程树、引用与校验问题，再按 path 用 `tools.flow.get` 读取目标流程，读 `assets/flow.template.md`、`docs/L2/architecture/architecture.md`（提取「应用划分」与「基础设施」的 participant 白名单；缺失组件先交 `project-docs` 补齐架构文档）与目标 `docs/flows/` 现状。
2. 确定流程边界与层级：哪些步骤内联在 `<details>`，哪些拆成 `children/` 独立子流程；不要为了拆而拆，短且只用一次的子流程保持内联。
3. 先写主流程（业务步骤、输入输出、触发条件），再为每个需要展开的步骤写子流程时序图；子流程引用按步骤编号顺序落到父流程。
4. 写文件前用自然语言向用户说明文档路径、流程边界、拆分与引用关系，等待用户明确确认后再写入；不贴 Markdown 原文。
5. 更新时同步父流程引用与子流程文档；删除过期步骤和重复正文，不保留「已废弃/已迁移」占位；写入走 `tools.flow.write` 或按需使用结构化操作（校验失败抛错不落盘），修改后再次调用 `tools.flow.list` / `tools.context.index` 校验，`issues` 清零；不自动 commit/push。

## 边界

- 不写业务 L1、架构 L2（`project-docs`）、领域模型（`domain-docs`）、DATA（`data-docs`）、GLOSSARY（`glossary-docs`）、ADR（`adr-docs`）、其他目录 `AGENTS.md`（`agent-guide`）；`docs/AGENTS.md` 归 `project-docs`。
