# Go

## 先看现有配置

- 标记：`go.mod`、`go.work`、`.golangci.yml` / `.golangci.yaml` / `.golangci.toml`、`Makefile`、CI。
- 已有命令优先：项目 `Makefile` / CI 里的 `golangci-lint run ...`、`go vet ./...`、`gofmt -l`、`go test ./...`；沿用项目命令和 `.golangci` 配置，不换规则、不并排再装第二套 linter。
- 只有现有工具缺失、且用户确认后才补最小方案：
  - 标准工具链已有则先用 `gofmt`、`go vet`；`golangci-lint` 按项目 Go 版本从 Releases 固定版本安装（给出命令，不自动装），配置用 `.golangci.yml`；老配置如不兼容当前版本，先提示用户用 `golangci-lint migrate` 或按安装版本生成，不手抄过时配置。
  - 常见规则可按项目需要启用/调整：`govet`、`staticcheck`、`errcheck`、`ineffassign`、`gocyclo`、`funlen`、`gofmt`/`goimports`；阈值以项目约定为准，不默认强加。

## 执行

- 检查：优先项目命令；单文件/改动范围可用 `gofmt -l <file>`、`golangci-lint run <package-or-file>`（需同包可编译）、`go vet`（包级）；输出转成 `file:line` + 规则/问题。
- 修复：仅在项目已有 autofix/format 命令时运行，如 `gofmt -w <file>`、`golangci-lint run --fix ...`；改后重跑检查。
- 验证：沿用项目已有 `go test ./...` / `go build ./...`，不新增单元测试；生成文件（如 `*.pb.go`）与 `vendor/` 不进检查范围。

## 守则

- 不靠 `//nolint` 批量过关；确需豁免时只写具体 linter 和原因。
- `docs/TECH-DEBT.json` 技术债清单与 `@contract` 由项目专用约定校验，不在这里重复检查。
