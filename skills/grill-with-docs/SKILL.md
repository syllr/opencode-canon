---
name: grill-with-docs
description: "对当前设计做分轮追问，并把定下的术语与决策写入 GLOSSARY / ADR；grilling + domain-modeling 的组合入口，手动显式调用。"
metadata:
  opencode/autoinvoke: false
---

同时使用 `grilling` 与 `domain-modeling` 两个 skill：

1. 用 `grilling` 的分轮追问把方案、边界与取舍问清，用户确认前不动手。
2. 结束前按 `domain-modeling` 的规则检查本轮定下的术语与架构决策，缺失的补写进 `GLOSSARY.md` / `docs/adr/`；不要重复已有内容。

来源：[mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/grill-with-docs`（MIT）。
