# JavaScript / TypeScript

## 先看现有配置

- 标记：`package.json` scripts、`tsconfig*.json`、ESLint（`eslint.config.*` / `.eslintrc*`）、Biome（`biome.json*`）、Prettier、锁文件（`pnpm-lock.yaml` / `yarn.lock` / `package-lock.json` / `bun.lock*`）、CI。
- 包管理器跟随项目；优先复用项目已有 scripts（如 `pnpm lint`、`pnpm typecheck`、`pnpm check`）和配置，不替换已用的 ESLint/Prettier/Biome，不并排装两套同类工具。
- 存在多个包（monorepo）时从对应 workspace 根运行，不把根配置当全部。

## 缺配置时（先确认再改）

- 没有 linter/formatter 时，用户确认后再选一套最小工具并写入项目配置：
  - 单工具优先 Biome（lint + format + import 排序，配置放 `biome.json*`）；需要框架/类型感知 ESLint 插件时沿用 ESLint；
  - 类型检查用项目已有 `tsconfig` + `tsc --noEmit`/项目 `typecheck` 脚本，不重复造类型规则。
  - 依赖用项目包管理器安装并锁定版本；不自动运行安装命令，给出命令由用户确认。
  - 可复用项目已有脚本名；没有统一入口时只建议最小 scripts，不强制统一命名。
- 生成物（构建输出、自动生成类型/客户端）按项目 ignore 配置排除。

## 执行

- 检查：优先项目 scripts；没有时用已安装工具执行，如 `eslint <path> --format json`、`biome check <path> --reporter=json`、`prettier --check <path>`、`tsc --noEmit`（项目配置允许时）；输出转成 `file:line` + 规则 + 问题。
- 修复：仅运行项目已有 autofix/format（如 `eslint --fix`、`biome check --write`、`prettier --write`），改后重跑检查；语义/跨文件问题不自动改。
- 验证：沿用项目已有 `typecheck` / `lint` / `build` / 测试命令，不新增单元测试。
- 豁免注释（`// eslint-disable-*` / `// biome-ignore`）只做最小范围并写规则与原因；不批量关规则。
