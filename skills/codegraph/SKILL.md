---
name: codegraph
description: "用 CodeGraph 查询代码结构、调用链与影响范围：符号搜索、单符号源码、调用方/被调用方、修改影响面与索引配置；需要结构化代码探索或修改前影响分析时使用。"
---

# codegraph — 代码结构与调用链查询

优先用 CodeGraph 而不是全文搜索回答“某符号在哪、调用谁、谁调用它、改动影响什么”。

## 先发现工具

CodeGraph 工具未 pin（不常驻 catalog）；未在 Code Mode catalog 列出时，先在 `execute` 里查签名：

```js
return await search({ namespace: 'codegraph' })
```

拿到签名后再在 `execute` 里调用 `tools.codegraph.*`。

## 参数与选择

- `tools.codegraph.explore({ query })`：自然语言问题、符号名或文件路径；一次返回相关符号源码、调用路径与影响范围。
- `tools.codegraph.query({ query, limit?, kind? })`：按名称搜索符号；`limit` 默认 20，`kind` 可选如 function / class。
- `tools.codegraph.node({ symbol, file? })`：单符号源码与调用链；同名用 `file` 消歧。
- `tools.codegraph.callers({ symbol, limit? })` / `tools.codegraph.callees({ symbol, limit? })`：精确调用方/被调用方，`limit` 默认 200。
- `tools.codegraph.impact({ symbol, depth? })`：修改影响面，`depth` 默认 2。
- `tools.codegraph.config_get()`：读取项目根 `codegraph.json`。
- `tools.codegraph.config_update({ patch })`：修改 `extensions`/`includeIgnored`/`exclude`/`include`（`null` 删除字段），写入后重建索引；需要权限 `canon.codegraph.config`，必须先说明原因并取得用户明确同意。

## 边界

- 查询类工具会自动先执行增量 `codegraph sync`；返回的源码视为已读，不要再用文件/文本搜索重复验证。
- 未就绪时返回提示：回退当前模式可用的文件/搜索工具（plain：`read`/`grep`/`glob`；full Code Mode：`tools.read`/`tools.shell`；无 `execute` 的直接工具模式：当前可用的直接工具）。
- 配置、文档等非代码内容照常用普通工具；符号语义、运行时行为不能只靠 CodeGraph 推断。
