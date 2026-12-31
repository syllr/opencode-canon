---
name: code-clean
description: 配置或使用项目自己的 lint/formatter/typecheck 规则：先识别项目语言、包管理器与已有质量工具配置，优先复用项目已有命令与规则；缺配置时先给最小方案，经用户确认后再写项目配置/脚本；支持 Go、Java、Python、JS/TS。触发词：配置 lint、加 linter、代码规范、代码质量、跑项目 lint/typecheck、修复 lint、code-clean。
---

# code-clean — 项目自己的质量规则

核心原则：**规则归项目，Skill 只负责识别、配置和在项目内执行**。同一信息只维护一份——优先用项目已有的 linter/formatter/typecheck 配置与命令，不在 Skill 里复制一套规则，不改项目现有工具让检查变绿。

## 1. 先读项目

1. 读项目根目录、`AGENTS.md` / `README.md`、CI 工作流、`Makefile` / `justfile`、`package.json` scripts 或构建文件，确认：
   - 语言与框架：`go.mod`（Go）、`pom.xml`/`build.gradle*`（Java）、`pyproject.toml`/`requirements*.txt`（Python）、`package.json`/`tsconfig*.json`（JS/TS），多语言仓逐个处理；
   - 包管理器与锁文件：`pnpm-lock.yaml` / `yarn.lock` / `package-lock.json` / `bun.lock*`、`uv.lock` / `poetry.lock` / `pdm.lock`、`mvnw` / `gradlew`；
   - 已有质量配置：`.golangci.yml`、PMD/Checkstyle/Spotless、ruff/mypy/pyright、ESLint/Biome/Prettier、`.editorconfig`、pre-commit/lefthook/husky。
2. 记录项目现有的检查和格式化命令（scripts、Makefile 目标、Maven/Gradle 目标）；这些是唯一事实源。
3. 如果已有成熟工具（例如项目已在用 ESLint + Prettier、Ruff、PMD），保留它，不替换、不并排再装第二套同类工具；只有用户明确要求迁移才更换。

## 2. 模式：配置 / 补齐

只有用户要求“配置 lint / 加质量检查 / 补规范”时进入：

1. 先列出检测结果、现有命令、缺什么；给出**最小方案**（要改的文件、工具、命令、是否要装依赖），包含至少一个“不改配置/不装依赖”的替代方案，等用户确认后再写。
2. 不自动安装依赖或下载工具；缺二进制时先写配置并给出安装命令，由用户执行或确认后再跑。版本以项目锁文件和现有依赖为准，不复制过时版本号。
3. 缺统一入口时才建议补最小命令（复用项目已有脚本/Makefile 命名；不要强制改名或新增整套固定命令）。已有命令能覆盖就不新建。
4. 老项目先把现状基线说清楚：不默认全仓强制 strict、不批量修历史问题；先让新增/改动代码可检查，规则收紧另行确认。
5. 改完把实际可用的命令和约定写到项目既有文档/配置中，并跑一次验证（至少确认配置可解析、检查命令能启动，并如实引用输出）。
6. 不自动 commit/push；不修改与质量配置无关的文件。

## 3. 模式：检查

1. 复用第 1 步找到的项目命令/配置；按文件类型只跑对应语言的检查，不跑无关工具。
2. 有统一命令（如 `make check`、`pnpm lint`、`./mvnw verify`）就用它；没有时分别跑项目已有 linter/formatter/typecheck。
3. 输出按 `file:line`（用 Markdown 超链接，如 `[src/a.ts:12](src/a.ts:12)`，不要用行内代码或纯文本）+ 规则/阶段 + 问题收敛，区分已有基线与本次改动；生成物、vendor、依赖目录不报。
4. 不为了让检查通过而改配置、关规则或改无关代码；`docs/TECH-DEBT.json` 技术债清单由专用约定校验，不在本 Skill 重复实现。

## 4. 模式：修复

1. 先跑检查记录基线，再只运行项目已有的 autofix/format 命令；语义、架构、跨文件问题不自动改。
2. 改后重跑同一检查并报告剩余问题；不批量关闭规则，不扩大忽略范围。
3. 确需忽略单个问题时，只允许最小范围豁免（单行/单文件）并写明具体规则和原因；规则不符合项目时，单独提出规则变更建议并等用户确认。

## 语言细则

- Go: [references/go.md](references/go.md)
- Java: [references/java.md](references/java.md)
- Python: [references/python.md](references/python.md)
- JS/TS: [references/typescript.md](references/typescript.md)
