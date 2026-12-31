# Java

## 先看现有配置

- 标记：`pom.xml`、`build.gradle` / `build.gradle.kts`、`mvnw` / `gradlew`、`config/` 规则集、CI。
- 优先复用项目已有 Maven/Gradle 质量插件与目标：
  - PMD：`pmd:check` / Gradle `pmdMain` / `check`；
  - Checkstyle：`checkstyle:check` / Gradle `checkstyleMain`；
  - Spotless：`spotless:check` / `spotlessApply`；
  - 项目已有测试/编译目标（如 `./mvnw verify`、`./gradlew check`）。
- 保留已有插件、规则集和版本；不替换已有风格工具，不并排添加 PMD 与 Checkstyle 做同一件事（除非项目本来如此）。

## 缺配置时（先确认再改）

- 先用现有编译/测试命令；需要补时给出最小方案，用户确认后才改 `pom.xml` / Gradle 构建文件：
  - 风格/格式：沿用项目已有风格，或只选 Checkstyle 或 Spotless 之一；
  - bug/坏味道：PMD（规则集放仓库内，如 quickstart 或项目自定义 XML）；
  - 规则集路径和版本跟随项目构建工具固定版本，不凭记忆复制配置；不改生成的源码（如 ANTLR/generated）检查范围。
- 不自动下载 Maven/Gradle 依赖或插件；给出需执行的构建命令，由用户确认后运行。

## 执行

- 检查：优先 `./mvnw ...` / `./gradlew ...`（或项目实际包装脚本）的已有目标；只对指定模块/文件时沿用项目已有参数，不自行拆散编译依赖。
- 修复：只跑项目已有格式化/autofix 目标（如 Spotless apply），重跑检查；不自动改业务代码。
- 验证：沿用项目已有编译/测试命令；不新增单元测试。
- 抑制注解（`@SuppressWarnings` 等）只做最小范围并写原因；不批量关规则。
