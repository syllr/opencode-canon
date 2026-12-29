# archify（上游来源与蒸馏说明）

- 上游：https://github.com/tt-a1i/archify
- 版本：3.5.0（`skill-release.json`）
- 许可：Apache-2.0（见同目录 `LICENSE`、`LICENSE-MIT`、`NOTICE`、`THIRD_PARTY_NOTICES.md`）
- 蒸馏：保留原 `SKILL.md`、`bin/`、`renderers/`、`schemas/`、`references/`、`shared/`、`assets/`、`examples/` 等运行与文档资产；移除了 `modules/code-analysis`（17MB 仓库体检模块）与 `website`。
- 文档体系约定：图产物写入 `docs/L2/assets/<name>.html`，可编辑源 JSON 同目录保存；`meta.feedback_links` 置 `false` 以隐藏外部反馈/仓库链接；生成后由 `opencode-scaffold` 插件的文档预览用 iframe 嵌入并通过 `data-node-id` / `data-edge-id` 支持节点/连线引用。
- 升级：重跑上游副本同步到本目录后，复核 `SKILL.md` 与本案约定，并删除不再需要的上游大模块。

- 预览内嵌：图 HTML 旁生成 `<name>.html.svg.gz.b64`（archify `export-svg` 的 SVG 经 gzip+base64）侧车文件，opencode-scaffold 预览时在浏览器解压为内联 SVG（保留 `data-node-id`/`data-edge-id` 供引用），避免宿主 inline HTML 约 1MB 上限；修改图后需同步重新生成 HTML、SVG 与侧车。
