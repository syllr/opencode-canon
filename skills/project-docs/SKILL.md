---
name: project-docs
description: "项目文档体系入口：维护 docs/ 下的业务（L1）、架构（L2）、契约、约束、数据模型（L2）与对齐；初始化/生成/更新 JSON 文档、检查路径、清理旧文档时用。领域模型（DOMAIN-MAP/DOMAIN）、GLOSSARY 与 ADR 归 domain-modeling，子目录 AGENTS.md 归 agent-guide。机械检查用 /docs-check，查看文档/Plan/图用文档面板。"
---

# project-docs — 项目文档体系

## 定位与文档布局

管理 `docs/` 内除领域模型、GLOSSARY、ADR、子目录 `AGENTS.md` 之外的文档；那些归 `domain-modeling` 和 `agent-guide`。内容文档是结构化 JSON，每篇逻辑文档一个 `.json`；只有 `docs/AGENTS.md` 与子目录 `AGENTS.md` 保持 Markdown。文档只写**当前态**；决策原因写 ADR（domain-modeling 管），历史归 git。

| 层 / 域 | 文档（JSON） | 管辖 |
|---|---|---|
| 规范 | `docs/AGENTS.md`（Markdown） | 本 skill（文档布局、归属、schema 规则） |
| L1 业务 | `docs/L1/BUSINESS.json`、`docs/L1/CAPABILITY.json`、`docs/L1/roles/<角色>.json` | 本 skill |
| L2 架构 | `docs/L2/ARCHITECTURE.json`、`docs/L2/CONSTRAINTS.json`、`docs/L2/CONTRACT.json` | 本 skill |
| L2 数据模型 | `docs/L2/DATA-MODEL-MAP.json` + `docs/L2/<域>/DATA-MODEL.json` | 本 skill |
| L2 领域模型 | `docs/L2/DOMAIN-MAP.json` + `docs/L2/<域>/DOMAIN.json` | `domain-modeling` |
| 图资产 | `docs/L2/assets/*.json`（archify 源）+ `*.html`（自包含离线产物） | 文档面板不索引 assets |

生成顺序：链内严格 **L1 → L2**，L2 内 **domain → 架构 → 数据模型**。任何改动先定位代码事实，再沿链向上判定该改哪层。业务事实只能来自用户提供的信息源，不从代码或下层文档推断。

## 通用流程

生成与更新走同一条流程：**先读模板，再扫目标位置判断有无既有产物**，有则更新、无则新建。每种 `type` 的字段骨架以对应 `assets/*.template.json` 为准，不要凭记忆写字段。

- schema 采用直出语义型：`{ "type", "title", "description", ...业务字段 }`；`type` 为 `business` / `capability` / `role` / `architecture` / `constraints` / `contract` / `domain-map` / `data-model-map` / `domain` / `data-model` / `glossary` 之一。
- 2 空格缩进、稳定字段顺序；规则、状态、关系、资产用数组，解释文字保持自然语言；每个条目保留稳定 key 或可定位 JSON pointer。
- 先读模板和上游已落盘 JSON，再读相关代码/配置；代码事实带 `File:Line`，无来源不臆造。
- 不复制其他文档正文；`codeRefs` 只写仓库根相对目录/文件，路径必须存在。接口契约只写组件方向、文件与入口函数，不抄签名/字段。
- 同一条事实在结构化字段与图之间保持一致；能力、角色、聚合、数据模型增减时双向同步清单与正文。
- 更新时删除下线内容、重复内容和过期占位；不保留「已废弃 / 已迁移」痕迹。
- 写完按 schema 校验（桌面文档面板检查按 type 返回 pointer 级问题）；不自动 commit / push。

## 分支：业务 L1

管辖 `docs/L1/BUSINESS.json`、`docs/L1/CAPABILITY.json` 与 `docs/L1/roles/<角色>.json`。

- 模板：`assets/business.template.json`（主文档）、`assets/capability.template.json`（产品能力）、`assets/role.template.json`（每角色一篇）。
- `business` 写参与方与角色、业务主线（价值链）、业务模式、业务规则；`capability` 写能力域、能力项、状态（`planned`）与优先级（`core|support|edge`），是能力状态的唯一维护处；`role` 写定位与职责、用户旅程（message / 控制块）与一句话用户故事。
- **业务事实只来自用户**：需求文档、访谈、用户明确结论；缺来源就向用户索取，不从代码或下层文档推断。
- 每个系统内角色在 `docs/L1/roles/<角色>.json` 成篇，主文档参与方表用 `roleRef` 指向该篇；角色增删时同步主文档。
- 产品能力对应的领域操作与 `domain-modeling` 的域 JSON 双向一致；「待规划」能力不得进入领域模型或架构模块。
- 业务规则分两层：L1 写大面业务规则与业务阈值，聚合级细化归领域域文档。

## 分支：架构 L2

管辖 `docs/L2/ARCHITECTURE.json`、`docs/L2/CONSTRAINTS.json`、`docs/L2/CONTRACT.json`。

- 模板：`assets/architecture.template.json`、`assets/constraints.template.json`、`assets/contract.template.json`。
- 读现有文档、`docs/L1/CAPABILITY.json`、各域 `DOMAIN.json` / `DATA-MODEL.json` 与代码事实。
- `architecture` 覆盖应用划分、模块划分、应用与模块关系、按应用的关键技术选型、版本兼容、基础设施摘要；不写 C4 图与长段协议/实现细节，部署参数归部署文档。
- `constraints` 只写非功能约束（安全、性能、合规、可观测性等类别与要求），错误重试契约归 `contract`。
- `contract` 按组件/进程写 `components[].inbound/outbound`，每条列出文件与 `functions` 入口函数；outbound 用 `target` 声明跨组件目标；错误与重试契约写 `errorRetry` 字段；不抄接口签名与字段，预览由插件查询 CodeGraph 展开符号与调用链。
- 模块的业务域归属取自 `DOMAIN-MAP.json`；「待规划」能力不增加应用模块或层节点；存储类依赖与各域 `DATA-MODEL.json` 一致。
- **图**：复杂关系图用 `skills/archify` 生成自包含离线 HTML + 源 JSON，放 `docs/L2/assets/`，在文档 `diagrams[]` 中引用；表格/卡片/规则/状态由插件原生渲染。

## 分支：数据模型 L2

管辖 `docs/L2/DATA-MODEL-MAP.json` 与 `docs/L2/<域>/DATA-MODEL.json`。

- 模板：`assets/data-model-map.template.json`（总览）、`assets/data-model.template.json`（域文档）。
- 读各域 `DOMAIN.json`（一个聚合一章）与架构文档的存储结论、代码中的 schema / 迁移 / 同步事实。
- 一个聚合对应一个数据模型（1:1）；总览写数据模型清单、存储选型与拓扑摘要、数据全景；域文档写数据资产、存储实体（表/文件 + 用途 + 归属模型）、结构化 ER 与数据流转（`er` / `flows` 图），不写逐字段/键模式大表。
- 存储实体可追溯到领域聚合/实体；存储选型理由归架构文档，领域语义归域文档，本分支只写存什么、怎么存、怎么流。
- 生成产物排除：根 `codegraph.json` 提交 `exclude: ["docs/**/assets/**", "**/.diagram-ab/**", "**/.scratch/**"]`；`docs/**/assets/**` 不进 CodeGraph 索引与文档检查清单。

## 分支：领域模型（转 domain-modeling）

`docs/L2/DOMAIN-MAP.json`、各域 `DOMAIN.json`、`GLOSSARY.json`、`docs/adr/` 由 `domain-modeling` skill 维护；生成/更新/对齐到领域层时调用该 skill，本 skill 只引用不复制。

## 对齐与初始化（align 流程）

用户要求生成/初始化文档、检查文档与代码差异、文档与代码对齐、旧文档清理融合时走本流程：

1. 读根 `AGENTS.md` 与 `docs/AGENTS.md`，按上表盘点 `docs/` 的现状（存在 / 缺失 / 空壳 / 旧 Markdown 残留）。
2. **生成**（`docs/` 缺失或残缺）：缺口清单交用户确认范围；逐份标注信息源（代码派生 or 用户访谈）；严格按 L1 → L2、L2 内 domain → 架构 → 数据模型逐份生成，每份按其模板与 schema 校验，再走下一份。
3. **更新/传播**：先定位代码改动落在哪一层，再沿链向上逐层判定「要改 / 不要改」并给依据；要改就按对应分支更新并验证。跨 2 层及以上或任一层存疑时回代码重走整链。
4. **全量对齐**：逐份读文档管辖代码与配置，对照代码事实、模板和上游文档核对；扫出差异写进报告，不自行修复。
5. **旧文档处置**：`docs/` 中不在预期基线的旧产物（包括旧 `.md` 内容文档），先核对是否仍承载独有事实；能融合则并入对应 JSON 后删除，否则报告用户确认删除；不静默删除。
6. 收尾：更新 `docs/AGENTS.md` 的布局与归属表，运行 `/docs-check`，报告改动与验证结果。

## 文档体系配置与机械检查

- 项目可选配置 `.opencode/scaffold.json`（兼容 `.opencode/docs-guard.json`）：

```json
{
  "docs": ["docs/**/*.json", "docs/**/*.md", "GLOSSARY.json", "GLOSSARY.md"],
  "pathPrefixes": ["docs/", "src/"],
  "required": ["docs/AGENTS.md"],
  "ownership": { "src/**": ["docs/**"] },
  "ignore": ["docs/**/assets/**"]
}
```

- `/docs-check` 与桌面文档面板检查：JSON 文档按 `type` 校验必填结构，检查 `codeRefs`、`diagrams.src`、契约入口文件与 `target` 引用；先修机械问题，不要改语义来迎合检查。
- 文档/Plan 查看：OpenCode 侧栏「文档」面板（或 `/docs` 命令）加载 `.json` 文档，按 `type` 渲染预览页；支持选中文字/块/图节点与连线引用到对话；`/docs <路径或标题>` 可直接定位。
- 边界：不写领域模型/GLOSSARY/ADR（`domain-modeling`）、不写子目录 `AGENTS.md`（`agent-guide`）、不写部署环境参数与测试流程、不自动提交。
