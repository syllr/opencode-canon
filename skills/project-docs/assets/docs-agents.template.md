# docs — 文档体系与文档规范

职责：维护 `docs/` 的目录布局、归属与维护规则；不存放业务与架构事实本身（事实在各层 JSON 文档中）。

## 文档布局

```text
docs/
├── AGENTS.md                         本文件，保持 Markdown
├── GLOSSARY.json                     统一术语
├── L1/
│   ├── BUSINESS.json                 业务全景与规则
│   ├── CAPABILITY.json               产品能力模型
│   └── roles/*.json                  每个系统内角色一篇
└── L2/
    ├── ARCHITECTURE.json             应用划分、技术选型、模块划分、基础设施
    ├── CONSTRAINTS.json              非功能约束
    ├── CONTRACT.json                 接口契约（文件 + 入口函数）与错误重试契约
    ├── DOMAIN-MAP.json               业务域清单、依赖与模块关系（domain-modeling）
    ├── DATA-MODEL-MAP.json           数据模型清单、存储拓扑、数据全景
    ├── assets/                       图资产：archify 源 JSON 与自包含 HTML
    └── <域>/DOMAIN.json + DATA-MODEL.json  领域模型与数据模型
```

## 归属

| 文档 | 管辖 |
|------|------|
| `docs/AGENTS.md`、L1 业务与能力、L2 架构/约束/契约、L2 数据模型、对齐 | `project-docs` |
| L2 领域模型、`GLOSSARY.json`、`docs/adr/` | `domain-modeling` |
| 子目录 `AGENTS.md` | `agent-guide` |

## 规则

- 一篇逻辑文档一个 JSON，直出语义型 schema（`type` + 业务字段）；字段骨架见对应 skill 的 `*.template.json`。
- 文档只写当前态；决策原因写 ADR，术语写 `GLOSSARY.json`，历史归 git。
- 生成顺序 L1 → L2；业务事实只来自用户，代码事实带 `File:Line`。
- 不复制其他文档正文；复杂图用 archify 生成自包含 HTML 放 `docs/L2/assets/`。
- 根 `codegraph.json` 排除 `docs/**/assets/**`、`**/.diagram-ab/**`、`**/.scratch/**`。
- 修改文档后运行 `/docs-check` 或桌面文档面板检查；不自动 commit / push。
