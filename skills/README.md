# 内置 skills

由 `opencode-scaffold` server 插件通过 `ctx.skill.transform` 注册，随插件版本走。

- `project-docs`：业务（L1）、架构（L2）、数据模型（L2）与文档对齐；模板在 `project-docs/assets/`。
- `domain-modeling`：`DOMAIN-MAP.json` / `DOMAIN.json`、`GLOSSARY.json`、`docs/adr/`；模板在 `domain-modeling/assets/`（JSON 文档模板）与 `adr.template.md`。
- `archify`：复杂关系图生成（上游 tt-a1i/archify 3.5.0，Apache-2.0），产物为自包含离线 HTML + 源 JSON，来源说明见 `archify/UPSTREAM.md`。
- `agent-guide`：子目录 `AGENTS.md` 与 `check-agents.mjs`；模板在 `agent-guide/assets/`。
- `grilling`：分轮追问方法（设计树 / frontier / 推荐答案 / 确认前不动手），`grill` 档位与下面两个 skill 的方法来源。
- `grill-me`：手动入口（`disable-model-invocation: true`），任何档位下显式触发 `grilling`。
- `grill-with-docs`：手动入口，`grilling` + `domain-modeling` 组合，追问后把术语 / 决策写入 GLOSSARY / ADR。

`project-docs` 的模板与 `domain-modeling` 的领域模板源自 workaide 文档体系；`agent-guide` 由 workaide 版本泛化（必检目录改为参数化）。`grilling` 系列源自 [mattpocock/skills](https://github.com/mattpocock/skills)（MIT，许可证见 `grilling/LICENSE`）。各 skill 的职责边界以各自 SKILL.md 为准。
