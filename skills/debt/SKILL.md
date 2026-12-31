---
name: debt
description: 查看/记录/清理 docs/TECH-DEBT.json 技术债清单：读列表输出账本，新增/修改/删除条目；字段固定、不写源码注释。
---

# 技术债（docs/TECH-DEBT.json 清单）

技术债只记录在项目根 `docs/TECH-DEBT.json` 的 `items` 列表里；修复后删除对应条目，不在源码注释里写技术债。

## 文件结构

```json
{
  "title": "技术债清单",
  "items": [
    {
      "id": "audit-partitions",
      "kind": "可靠性",
      "severity": "高",
      "title": "审计分区只预创建两个月",
      "defect": "启动与周期任务只预创建当前月和下月分区，不回补更早缺失的月份",
      "reason": "当前默认审计保留周期内的历史分区已存在",
      "consequence": "跨月停机后写入历史月份审计日志会因分区缺失而失败",
      "trigger": "服务跨月停机，或需要回补历史审计日志时",
      "plan": "增加缺失月份检查并补建历史分区",
      "codeRefs": [{ "path": "server/api-server/src/audit-partitions.ts", "line": 20 }]
    }
  ]
}
```

- 必填：`kind`（设计 / 性能 / 可靠性 / 可维护性 / 兼容性 / 安全）、`severity`（高 / 中 / 低）、`title`、`defect`、`consequence`。
- 可选：`id`、`reason`、`trigger`、`plan`、`codeRefs`（`[{ "path", "line"? }]` 关联代码位置）；`trigger` 写何时必须回来处理。
- 校验与读写用插件技术债工具 `tools.debt.list` / `add` / `update` / `remove`（写前按技术债 schema 校验）；工具未在 Code Mode catalog 列出时，先在 `execute` 里 `search({ query: 'tools.debt' })` 获取签名再调用；`docs/TECH-DEBT.json` 不进入 7 类内容文档列表。
- 向用户提及 `docs/TECH-DEBT.json` 或 `codeRefs` 文件路径时用 Markdown 超链接（如 `[docs/TECH-DEBT.json](docs/TECH-DEBT.json)`），不要用行内代码或纯文本。
- 不得用技术债条目替代信任边界校验、防止数据丢失的错误处理、安全、无障碍或用户明确要求的东西。

## 查看（只读）

- 查看用 `tools.debt.list`；新增用 `tools.debt.add`，修改用 `tools.debt.update`，删除用 `tools.debt.remove`；读取 `docs/TECH-DEBT.json` 的返回结果；文件不存在或 `items` 为空输出 `没有技术债。`
- 输出 `<N> 条技术债，其中 <M> 条未写触发条件。`，逐条列出级别、标题、类型、缺陷与触发条件（缺失写 no-trigger）。
- 缺必填字段、非法枚举或未知字段报「标记问题」。
- 只读报告，不修改文件；详细查看与引用可打开项目视图面板的「技术债」页签。

## 记录 / 修改 / 清理

- 故意留下已知上限、简化方案或当前不支持的场景时，用 `tools.debt.add` 在 `docs/TECH-DEBT.json` 的 `items` 中新增一条；只在回复里说明不算记录。
- 修改/删除前先用 `tools.debt.list` 读取当前清单，用自然语言说明要改/删哪个条目（不贴整份 JSON），用户确认后再用 `tools.debt.update` / `tools.debt.remove` 写入，不顺手改其他条目。
- 修复后用 `tools.debt.remove` 删除对应条目；不要让已解决债务留在清单里。文件不存在时 `tools.debt.add` 会自动创建 `{ "title": "技术债清单", "items": [] }`。
