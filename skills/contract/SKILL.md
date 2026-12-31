---
name: contract
description: "维护代码里的 @contract 文档注释标记：用 tools.contract.inspect 检查声明是否契约及标记是否合法，用 tools.contract.set 打上/修改 inbound/outbound/job 标签，用 tools.contract.remove 删除标签，按需用 tools.contract.scan 查漏 public/exported 候选；不维护契约 JSON。"
---

# contract — 代码注释契约标记

契约的唯一来源是紧贴声明的文档注释里的 `@contract` 块；不生成或维护契约 JSON / Markdown 文件。插件读侧从 CodeGraph `nodes.docstring` 扫描标记，拓扑只按 CodeGraph `calls` 实时计算。

## 何时写

- 新增或修改跨组件边界函数时，在同一次编辑里同步写/改标记：组件对外入口（HTTP route 注册/controller、消费入口等）用 `inbound`；内置定时任务入口用 `job`（定时触发入口）；调用其他组件或外部服务的 client / 远程调用入口用 `outbound`。
- 只标真正的跨组件边界；内部 helper、第三方/依赖库代码不写。边界消失、重命名或移动时同步删改标记。
- 工具流（工具未在 Code Mode catalog 列出时，先在 `execute` 里 `search({ query: 'tools.contract' })` 获取签名再调用）：
  1. 改动前后用 `tools.contract.inspect({ path, symbol? | line? })` 看目标声明的状态（`contract` / `contract-invalid` / `candidate` / `internal`）、现有 `@contract` 解析问题与跨文件调用线索。
  2. 判断为跨组件边界时用 `tools.contract.set({ path, symbol? | line?, kind, component, module, id, title, target?, responseError?, retryError? })` 写入或更新 `@contract` 段；`inbound`/`job` 用 `responseError`（写 `response.error.*`），`outbound` 用 `retryError`（写 `retry.error.*`）且可带 `target`。工具保留同注释里的说明文字并在写后同步 CodeGraph。
  3. 边界消失时用 `tools.contract.remove({ path, symbol? | line? })` 删除 `@contract` 段。
  4. 需要全仓或目录查漏时用 `tools.contract.scan({ path? })` 列出 public/exported 但缺 `@contract` 的候选，再逐个人工确认。
- 自动编辑支持 `/** ... */` 文档注释（JSDoc/Javadoc 等）与 Go `//` 行注释；Python docstring 等暂不自动编辑，可手动改后再用 `inspect` 校验。不挂文件写入 hook、不批量补全。

## 格式

写在紧贴声明的标准文档注释块里（JSDoc / Javadoc / Go doc / Python docstring），CodeGraph 能提取 `docstring` 的声明（function / method / class 等；对象字面量属性上的注释不会进入 docstring）。`@contract` 之后连续写 `key: value` 行，遇到第一个非 `key: value` 行（空行、`@param`、说明文字或注释结束）即结束：

```ts
/**
 * @contract
 * kind: inbound
 * component: api-server
 * module: knowledge
 * id: knowledge-routes
 * title: 知识库路由
 * response.error.format: 错误响应统一含 statusCode、code、kind、retryable、message、details
 * response.error.branch: 按 code / kind / statusCode / retryable 分支，不匹配 message 文本
 */
```

```ts
/**
 * @contract
 * kind: outbound
 * component: api-server
 * module: data-access
 * id: data-access-query
 * title: data-access 查询调用
 * target: data-access
 * retry.error.retryable: 仅 retryable: true 的 408、429、5xx（除 501）与网络超时/断连自动重试
 * retry.error.idempotency: 仅幂等请求自动重试，最多 3 次尝试
 * retry.error.backoff: 指数退避加全抖动，基础 300ms、倍率 2、单次等待上限 5s
 * retry.error.retryAfter: 429 / 503 带 Retry-After 时优先遵循，上限 30s
 * retry.error.branch: 按 code / kind / statusCode / retryable 分支，不匹配 message 文本
 */
```

- 必填：`kind`（只能是 `inbound` / `outbound` / `job`）、`component`、`module`、`id`、`title`；同一 `kind:component:module:id` 不重复。
- `inbound` / `job`：错误信息只用 `response.error.<key>`；不允许 `target` 与 `retry.error.*`（`job` 的错误区显示为任务错误处理）。
- `outbound`：可带 `target`（目标组件/服务）；调用错误与重试信息只用 `retry.error.<key>`；不允许 `response.error.*`。
- 禁止裸 `error.*` 或未知字段；格式错误与重复条目会在「契约」页签显示为标记问题，不会静默丢弃。

## 查看

- 侧栏「项目视图」面板的「契约」页签左侧按源码目录树列出所有标记条目（单链目录压缩、叶子第一行方法名与 inbound/outbound/job 标签、第二行契约标题），顶部可按 `全部`/`Inbound`/`Outbound`/`Job` 下拉筛选；右侧嵌入 HTML/SVG 显示契约声明、方法名、黑色加粗的入参/出参标题与 CodeGraph 原始文本、file:line（点击打开源码）、错误子信息、以及入口向下或出向向上展开的调用拓扑图；右侧任意文字选中可「引用」，拓扑节点单击选中显示「引用」、双击打开源码；不落盘拓扑 JSON，不调用模型。
- `canon_open_topology({ component, entry?, function? })` 只负责打开「契约」页签并定位条目。
- 静态 CodeGraph `calls` 不包含反射、动态派遣、异步 MQ 与跨进程 HTTP 调用；拓扑缺口需点开源码人工核对。
