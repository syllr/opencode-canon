# docs — 文档体系与文档规范

职责：维护 `docs/` 的目录布局、归属与维护规则；不存放业务与架构事实本身（事实在各主题 Markdown 文档中）。

## 文档布局

```text
docs/
├── AGENTS.md                         本文件，保持 Markdown
├── GLOSSARY.md                       统一术语（type: glossary）
├── L1/
│   ├── business/*.md                 业务主题：业务全景、产品能力（type: business，按主题拆小文档）
│   └── roles/*.md                    每个系统内角色一篇（type: role）
├── L2/
│   ├── architecture/*.md             架构主题：应用架构（含技术选型、基础设施）、业务域地图、数据模型地图（type: architecture，按主题拆小文档）
│   └── <域>/                         每域一个目录（与代码模块目录同名）
│       ├── DOMAIN.md                 领域模型（type: domain）
│       └── DATA-MODEL.md             数据模型（type: data-model）
└── flows/                             流程独立分组（面板显示为「流程」，type: flow，归属 flow-docs）
    └── <流程>/<流程>.md               根流程
        └── children/<子流程>/<子流程>.md 子流程（可继续 children/ 递归）
```

## 归属

| 文档 | 管辖 |
|------|------|
| `docs/AGENTS.md`、L1 业务与角色、L2 架构与数据模型、对齐 | `project-docs` |
| 流程（`docs/flows/**`） | `flow-docs` |
| L2 领域模型、`GLOSSARY.md`、`docs/adr/` | `domain-modeling` |
| 子目录 `AGENTS.md` | `agent-guide`（`docs/AGENTS.md` 内容归 `project-docs`，不要求 `agent-guide` 标记） |

## 规则

- 内容文档是 Markdown：YAML frontmatter 只写 `type` 与 `title`，`type` 为 `business` / `role` / `architecture` / `domain` / `data-model` / `flow` / `glossary` 之一；正文从 `# 标题` 开始。
- 所有 `AGENTS.md`（含 `docs/AGENTS.md` 与子目录 `AGENTS.md`）属于 agent.md 体系，保持 Markdown，不作为内容文档，不进文档清单。
- 一篇只讲一个主题/概念；同类型可以有多篇小文档，不合并成大文档。
- 正文用标题分级、表格、列表与 Mermaid 代码块表达；不写 JSON，不引用 `assets/` 下的 HTML 图资产。
- 业务域地图与数据模型地图是 `architecture` 类型的手写文档，更新时以各篇 `DOMAIN.md` / `DATA-MODEL.md` 为素材保持一致。
- 文档只写当前态；决策原因写 ADR，术语写 `GLOSSARY.md`，历史归 git；不留模板占位（`{占位}`、`TODO`、待填标记）与治理套话；不出现 `SSOT`、单一事实源、唯一事实源字样。
- 可点击导航链接只允许上层指向下层（L0 / L1 可链 L2；流程文档可链 L1/L2 及下级子流程），下层不链回上层（子流程不链回父流程）；下层引用上层只做精简文字提及。
- 删除或迁移章节时删净并顺延编号，禁止保留「已迁移 / 已删除至 X」占位。
- 需要关联代码事实时在正文「相关代码」表列出路径（必须存在）。
- 不维护 `docs/L2/assets/` 图资产与 JSON 内容文档；复杂图用 Mermaid 直接写在正文。
- 链内只有一条 L1 → L2；流程是独立分组（`docs/flows/**`，面板显示为「流程」），在 L2 之后生成并允许引用 L1/L2 文档，由 `flow-docs` 维护；流程按 `<流程名>/<流程名>.md` + `children/<子流程名>/<子流程名>.md` 递归，父流程用 `子流程：[短标题](./children/.../...)` 单向引用，流程树按父流程引用步骤编号排序并显示「编号 + 短标题」；业务事实只来自用户，代码事实带 `File:Line`；生成自上而下（先读上层已落盘产物再生成下层），变更自下而上（代码先行，先判 L2 再判 L1）。
- 不复制其他文档正文；复杂图用 Mermaid 直接写在对应 Markdown 中。
- 文档内容直接用普通文本文件读写；合法内容文档清单用 `tools.docs.list`，初始化盘点/旧文档清理用当前模式可用的文件枚举列出全部 `docs/**/*.md`；`docs/AGENTS.md` 不参与内容文档清单；不自动 commit / push。
