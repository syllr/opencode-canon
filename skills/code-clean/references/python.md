# Python

## 先看现有配置

- 标记：`pyproject.toml`、`requirements*.txt`、`uv.lock` / `poetry.lock` / `pdm.lock`、`ruff.toml` / `.ruff.toml`、`.flake8`、`mypy.ini`、`pyrightconfig.json`、`setup.cfg`、CI。
- 包管理器跟随项目：`uv run ...`、`poetry run ...`、`pdm run ...` 或项目已有虚拟环境；不新建第二套锁文件/虚拟环境。
- 已有 Ruff / Black / Flake8 / mypy / pyright 配置优先复用，不在 Skill 中复制规则；已有多个工具按项目原样运行，不擅自替换。

## 缺配置时（先确认再改）

- 新项目或完全没有配置时，最小方案优先 **Ruff**（lint + format），需要类型检查且项目有相应依赖时再加 `mypy` 或 `pyright`；用户确认后才写 `pyproject.toml` / `ruff.toml`，并给出安装命令（不自动 `pip install` / `uv add`）。
- 规则与阈值按项目约定；不凭记忆复制版本号，使用项目锁文件或工具当前文档；老项目先建立基线，只卡新增/改动代码。
- 生成代码、迁移目录、vendor 目录按项目 ignore/排除配置处理。

## 执行

- 检查：优先项目脚本/Makefile；没有时按已安装工具运行，如 `ruff check . --output-format=json`、`ruff format --check .`、`mypy .` / `pyright`（仅当项目已配置）。
- 修复：只运行项目已有 autofix/format，如 `ruff check --fix`、`ruff format`；改后重跑检查。
- 验证：沿用项目已有 `pytest` 等测试命令，不新增单元测试；输出转成 `file:line` + 规则 + 问题。
- 豁免（`# noqa`）只做最小范围并写规则与原因；不批量关闭规则。
