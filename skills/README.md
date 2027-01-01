# 内置 skills

由 `opencode-canon` server 插件通过 `ctx.skill.transform` 注册，随插件版本走。

- `project-docs`：业务、角色、架构、Data（实体物理源）与文档对齐；business / role / architecture / data 模板在 `project-docs/assets/`，domain / glossary / ADR 模板在 `domain-modeling/assets/`，流程模板与流程新建/编辑委派 `flow-docs`；所有内容文档 frontmatter 必填 `type` / `title` / `description`；Data 按 `docs/DOMAIN/<域>/data/<实体>.md` 每实体一篇平铺，是实体下的物理数据/物理源（一篇列多个 `## 物理源`、`## 字段` 用 ``- `字段名`（类型，必填|可选）：说明`` 列物理字段），`## 物理关联` 用 `归属 / 引用 / 派生 → 字段 xxx → [同域目标实体]({目标实体}.md)：说明` 表达同域物理关系（跨域关系写 DOMAIN 实体关系）；运行时实例不写进模型文档；合法内容文档清单用 `tools.docs.list`（Markdown 清单；未在 catalog 时先 search）；上下文索引用 `tools.context.index`（Markdown 紧凑导航索引 + 全仓 issues，不含正文细节），读写 Data 用 `tools.data.{list,get,write}` 与结构化操作，初始化盘点/旧文档清理用文件枚举列出全部 `docs/**/*.md`。
- `flow-docs`：维护 `docs/flows/**` 流程文档（type `flow`）的新建、编辑、子流程拆分/合并与对齐；模板在 `flow-docs/assets/flow.template.md`；流程按 `<流程名>/<流程名>.md` + `children/` 递归，主流程用 `flowchart TD`、子流程用 participant 只取自 `docs/L2/architecture/architecture.md`「应用划分」/「基础设施」的小型时序图（缺失先修架构文档），父流程用 `子流程：[短标题](./children/.../...)` 单向引用；修改前后通过 `tools.context.index` 与 `tools.flow.{list,get,write}` 查看流程树、引用与结构问题，高频改动可按需用结构化操作 `create_subflow` / `move` / `rename`（`get`/`write` 遇格式非法抛错）。
- `review` / `audit` / `debt`：`review` 审查指定改动/文件或描述范围（默认当前改动）、`audit` 全仓审计（固定分组 + 四段式中文报告，只读，不写单测），`debt` 通过 `tools.debt.*` 查看/记录/清理 `docs/TECH-DEBT.json` 技术债清单（字段固定，不写源码注释）。
- `code-clean`：配置或运行项目自己的 lint/formatter/typecheck 规则。识别语言与已有质量配置后优先复用项目命令；缺配置时先给最小方案、经用户确认后再写配置；不自动安装依赖、不替换已有工具（Go/Java/Python/JS+TS 细则在 `references/`）。
- `domain-modeling`：各域 `docs/DOMAIN/<域>/DOMAIN.md`、`docs/GLOSSARY.md`、`docs/adr/`；域、术语与 ADR 模板在 `domain-modeling/assets/`；`DOMAIN.md` 用 `## 聚合根` 列聚合根与内部实体、`## 只读视图` 单列只读实体、`## 实体` 平铺实体（`实体类型`、`实例标识`、`物理源：[{实体名}](data/{实体}.md)`、`属性`（Property）、`关系`（命名 Link + 基数）、`规则`、`Action`（写操作）、`Function`（无状态无副作用读/算）与 `事件`）；聚合根是聚合对外唯一入口，内部实体 Action/Function 只对内由聚合根编排，只读视图不参与聚合、无 Action/事件；跨域关系写实体 `#### 关系` / `#### 事件`，无实体关系的跨域依赖写 `## 边界说明`；ADR 按 `docs/adr/<slug>/<slug>.md` + `children/<子slug>/<子slug>.md` 父子目录组织，frontmatter `type: adr` + `title` + `description`，父决策列子决策、子决策不反向链接父决策，slug 唯一、无编号/状态/历史，当前决策过时做全局 GC；修改前后通过 `tools.context.index` 与 `tools.domain.{list,get,write}` / `tools.adr.{list,get,write}` 查看领域实体解析、决策树、引用与结构问题，高频改动可按需用结构化操作（DOMAIN `add_entity`/`add_relation`/`rename_entity`、ADR `create`/`move`/`rename`）；`get`/`write` 遇格式非法抛错。
- `agent-guide`：子目录 `AGENTS.md` 与 `check-agents.mjs`；模板在 `agent-guide/assets/`；`docs/AGENTS.md` 归 `project-docs`，不要求 `agent-guide` 标记。
- `grilling`：分轮追问方法（设计树 / frontier / 推荐答案 / 确认前不动手），`确认` 档与下面两个 skill 的方法来源。
- `grill-me`：手动入口（`metadata.opencode/autoinvoke: false`），任何档位下显式触发 `grilling`。
- `grill-with-docs`：手动入口，`grilling` + `domain-modeling` 组合，追问后把术语 / 决策写入 GLOSSARY / ADR。
- `plan-add` / `plan-edit` / `plan-manage` / `plan-tidy`：全局 `~/.opencode/plan/` Markdown 计划的新建、维护、管理与整理（按计划 frontmatter 的 `project` 归属项目，插件只列当前项目的计划）；读写与删除走插件 `tools.plan.list` / `read` / `write` / `remove` 工具；frontmatter 保留 `template: opencode-canon/plan` + `project`，任务用 `[ ]/[~]/[x]/[-]` 标记；写文件前先用自然语言说明计划的归属、文件名、章节/任务流程与改动要点（不贴 Markdown 原文），停下等待用户明确确认。

文档与计划给用户确认或汇报时均用自然语言说明安排与改动流程，不贴 JSON/Markdown 原文，确认后再写入。

`project-docs` 的模板、`flow-docs` 的流程模板与 `domain-modeling` 的领域模板源自 workaide 文档体系；文档正文使用 Markdown + Mermaid；`agent-guide` 由 workaide 版本泛化（必检目录改为参数化）。`grilling` 系列源自 [mattpocock/skills](https://github.com/mattpocock/skills)（MIT，许可证见 `grilling/LICENSE`）。`review` / `audit` 与规则提示词蒸馏自 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)（MIT）。各 skill 的职责边界以各自 SKILL.md 为准。
