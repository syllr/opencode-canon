---
name: analyze-module-relations
description: "轻量分析当前工作区同层 DDD 关系（模块 依赖/share/export/contract；数据模型 依赖/引用），更新 DOMAIN-MAP / DATA-MODEL-MAP 的 JSON 关系字段；初始化或更新文档关系图时使用。"
---

按三步做，只维护关系表：

1. 运行确定性提取脚本（脚本在本 skill 目录的 `scripts/extract-relations.mjs`，工作区根作参数）：
   ```sh
   node <本 skill 目录>/scripts/extract-relations.mjs <工作区根>
   ```
   输出候选关系行与代码依据。
2. 审核候选：只保留有代码依据的**模块层同层关系**；类型限定 `依赖 / share / export / contract`（共享内核用 `share`，组合根端口注入用 `contract`，模块公开导出被消费用 `export`，包/源码直接依赖用 `依赖`）。证据写文件路径或符号名；没有证据不编造。
3. 更新文档关系表：
   - `docs/L2/DOMAIN-MAP.json`：只更新 `moduleRelations[]`（每条 `{ from, relation, to, evidence }`，`from`/`to` 用 `domains[].key`，`relation` 限定 `dependency / share / export / contract`）。
   - `docs/L2/DATA-MODEL-MAP.json`（若脚本给出数据模型候选）：更新对应数据模型关系字段（若存在），源/目标写业务域或模型名，`evidence` 写代码依据。
   - 保留其他字段与图资产引用，不改代码。

修改领域/模块文档或代码结构后，顺手按同样方式维护这些表，保持轻量。
