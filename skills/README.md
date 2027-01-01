# 内置 skills

由 `opencode-canon` server 插件通过 `ctx.skill.transform` 注册，随插件版本走。

- `project-docs`：业务、角色、架构、数据模型与文档对齐；business / role / architecture / data-model 模板在 `project-docs/assets/`，domain / glossary 模板在 `domain-modeling/assets/`，流程模板与流程新建/编辑委派 `flow-docs`；合法内容文档清单用 `tools.docs.list`（未在 catalog 时先 search），初始化盘点/旧文档清理用文件枚举列出全部 `docs/**/*.md`。
- `flow-docs`：维护 `docs/flows/**` 流程文档（type `flow`）的新建、编辑、子流程拆分/合并与对齐；模板在 `flow-docs/assets/flow.template.md`；流程按 `<流程名>/<流程名>.md` + `children/` 递归，主流程用 `flowchart TD`、子流程用 participant 只取自 `docs/L2/architecture/architecture.md`「应用划分」/「基础设施」的小型时序图（缺失先修架构文档），父流程用 `子流程：[短标题](./children/.../...)` 单向引用。
- `review` / `audit` / `debt`：`review` 审查指定改动/文件或描述范围（默认当前改动）、`audit` 全仓审计（固定分组 + 四段式中文报告，只读，不写单测），`debt` 通过 `tools.debt.*` 查看/记录/清理 `docs/TECH-DEBT.json` 技术债清单（字段固定，不写源码注释）。
- `code-clean`：配置或运行项目自己的 lint/formatter/typecheck 规则。识别语言与已有质量配置后优先复用项目命令；缺配置时先给最小方案、经用户确认后再写配置；不自动安装依赖、不替换已有工具（Go/Java/Python/JS+TS 细则在 `references/`）。
- `domain-modeling`：各域 `DOMAIN.md`、`docs/GLOSSARY.md`、`docs/adr/`；域、术语与 ADR 模板在 `domain-modeling/assets/`。
- `agent-guide`：子目录 `AGENTS.md` 与 `check-agents.mjs`；模板在 `agent-guide/assets/`；`docs/AGENTS.md` 归 `project-docs`，不要求 `agent-guide` 标记。
- `grilling`：分轮追问方法（设计树 / frontier / 推荐答案 / 确认前不动手），`确认` 档与下面两个 skill 的方法来源。
- `grill-me`：手动入口（`metadata.opencode/autoinvoke: false`），任何档位下显式触发 `grilling`。
- `grill-with-docs`：手动入口，`grilling` + `domain-modeling` 组合，追问后把术语 / 决策写入 GLOSSARY / ADR。
- `analyze-module-relations`：轻量分析同层 DDD 关系（短说明 + `scripts/extract-relations.mjs` 确定性提取候选），更新 `architecture/domain-relations.md` 的域间关系。
- `plan-add` / `plan-edit` / `plan-manage` / `plan-tidy`：全局 `~/.opencode/plan/` Markdown 计划的新建、维护、管理与整理（按计划 frontmatter 的 `project` 归属项目，插件只列当前项目的计划）；读写与删除走插件 `tools.plan.list` / `read` / `write` / `remove` 工具；frontmatter 保留 `template: opencode-canon/plan` + `project`，任务用 `[ ]/[~]/[x]/[-]` 标记；写文件前先用自然语言说明计划的归属、文件名、章节/任务流程与改动要点（不贴 Markdown 原文），停下等待用户明确确认。

文档与计划给用户确认或汇报时均用自然语言说明安排与改动流程，不贴 JSON/Markdown 原文，确认后再写入。

`project-docs` 的模板、`flow-docs` 的流程模板与 `domain-modeling` 的领域模板源自 workaide 文档体系；文档正文使用 Markdown + Mermaid；`agent-guide` 由 workaide 版本泛化（必检目录改为参数化）。`grilling` 系列源自 [mattpocock/skills](https://github.com/mattpocock/skills)（MIT，许可证见 `grilling/LICENSE`）。`review` / `audit` 与规则提示词蒸馏自 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)（MIT）。各 skill 的职责边界以各自 SKILL.md 为准。
