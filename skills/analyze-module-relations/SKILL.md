---
name: analyze-module-relations
description: "轻量分析当前工作区同层 DDD 模块关系（依赖 / share / export / contract），并更新 docs/L2/architecture/domain-relations.md 的域间关系；Prisma 数据模型关系仅作参考输出，不写入文档；初始化或更新文档关系时使用。"
---

按三步做，只维护业务域地图的域间关系；向用户说明时文件路径用 Markdown 超链接（如 `[docs/L2/architecture/domain-relations.md](docs/L2/architecture/domain-relations.md)`），不要用行内代码或纯文本：

1. 运行确定性提取脚本（脚本在本 skill 目录的 `scripts/extract-relations.mjs`，工作区根作参数）：
   ```sh
   node <本 skill 目录>/scripts/extract-relations.mjs <工作区根>
   ```
   输出候选关系行与代码依据。默认读取工作区 `modules/<分组>/<模块>/package.json`、`server/api-server/src/server.ts` 与常见 Prisma schema 路径；其他仓库结构在 `.opencode/relation-analysis.json`（或 `REL_CONFIG`）配置 `modulesRoot` / `compositionRoot` / `prismaSchema` / `factoryMap` / `varToModule` / `sharedKernel` / `sharedFactories` / `sharedSymbols`。
2. 审核候选：只保留有代码依据的**模块层同层关系**；类型限定 `依赖 / share / export / contract`（共享内核用 `share`，组合根端口注入用 `contract`，模块公开导出被消费用 `export`，包/源码直接依赖用 `依赖`）。证据写文件路径或符号名；没有证据不编造。脚本输出的数据模型关系候选仅作参考，不写入文档。
3. 更新业务域地图 `docs/L2/architecture/domain-relations.md`：
   - 在「域间关系」下按业务域清单顺序维护 `### {主动域} → {对方域}` H3 小节；同一对域可有多条关系，在该 H3 下用无序列表逐条写清主语、动作、宾语，句末可用括号附代码依据；关系模板以现有 `domain-relations.md` 为准。
   - 新关系先写清哪个域对哪个域做了什么或依赖对方提供的什么；不改 `DOMAIN.md` / `DATA-MODEL.md` 的关系结论，不改代码。

修改领域/模块文档或代码结构后，顺手按同样方式维护域间关系，保持轻量。
