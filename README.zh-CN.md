# MaskRail

MaskRail 是一个本地优先的文本、图片与 PDF 脱敏工作台，面向需要分享日志、配置片段、请求转储、排障截图和文档的开发者。

所有处理都发生在你的机器上。Studio 在浏览器中运行，CLI 和 MCP 工具读取本地文件并写出本地脱敏结果。无需账号，没有上传流程，也没有托管处理服务。

> 发布前，先脱敏。

## 你可以用它做什么

- 清理日志、调用栈、`.env` 文件、请求转储、JSON、YAML、Docker Compose 片段和支持包。
- 在浏览器本地手动画框打码截图（黑框、马赛克、模糊），导出自动剥离 EXIF 元数据。
- 在浏览器本地逐页手动画纯黑框脱敏 PDF，导出时从空白文档逐页栅格重建，移除原文本层与元数据。
- 在新增或调整检测规则前测试规则包。
- 在 shell、CI 或本地自动化流程中对本地文本文件做脱敏。

内置规则覆盖常见开发者泄露模式，包括 API key、Bearer token、JWT、Cookie、Authorization header、GitHub token、AI 服务 key、云凭据、Stripe key、疑似支付卡号、Webhook URL、数据库 URL、Redis URL、邮箱、IP、本地路径、私钥和中国本地身份格式。

详细说明见 [功能能力](docs/zh-CN/product/capabilities.md) 和 [规则覆盖](docs/zh-CN/development/rule-coverage.md)。

## 文档

完整中英双语文档站已上线：**[doc.maskrail.com](https://doc.maskrail.com)**（由 `apps/docs` 直接从 `docs/` 源文件构建），浏览器应用 Studio 内也保留了 `/docs` 阅读区：

- [在线文档 — 简体中文](https://doc.maskrail.com/zh-CN/)（[Markdown 源文件](docs/zh-CN/)）
- [Online Docs — English](https://doc.maskrail.com/en/)（[Markdown source](docs/en/)）

常用入口：

- [自部署](docs/zh-CN/deployment/self-hosting.md)
- [GitHub Pages 部署](docs/zh-CN/deployment/github-pages.md)
- [图片打码](docs/zh-CN/tools/image-redactor.md)
- [PDF 脱敏](docs/zh-CN/tools/pdf-redactor.md)
- [CLI](docs/zh-CN/tools/cli.md)
- [MCP](docs/zh-CN/tools/mcp.md)
- [规则编写](docs/zh-CN/development/rule-authoring.md)
- [隐私模型](docs/zh-CN/product/privacy-model.md)

## 项目结构

MaskRail 是一个 monorepo，包含以下主要应用与工具入口：

- `apps/studio`：浏览器工作台，用于日志脱敏、图片手动打码、PDF 视觉脱敏和规则测试。
- `apps/docs`：独立双语静态文档站构建器（`doc.maskrail.com`）。
- `packages/cli` 和 `packages/mcp`：面向 shell、CI 和本地自动化流程的文件路径工具。

共享包：

- `packages/core`：文本扫描和脱敏引擎。
- `packages/rules`：内置规则包。
- `packages/image-redactor-core`：零外部依赖的纯像素与 Canvas 图片打码核心引擎。
- `packages/pdf-redactor-core`：PDF 归一化坐标、页级区域隔离与空白 PDF 逐页栅格重建核心引擎。
- `packages/local-files`：CLI 和 MCP 共用的本地文件适配器。

包边界和依赖流向见 [项目结构](docs/zh-CN/development/project-structure.md)。

## 隐私模型

MaskRail 遵循一个简单原则：原始内容应留在浏览器运行时或本地文件中。

- Studio 严格在浏览器本地处理文本、图片与 PDF 输入。
- CLI 和 MCP 工具返回路径、数量和摘要，而不是原始命中值。
- service worker 只缓存同源静态应用资源。
- MaskRail 不会把用户内容写入 `localStorage`。

参见 [隐私](PRIVACY.zh-CN.md)、[安全](SECURITY.zh-CN.md)、[隐私模型](docs/zh-CN/product/privacy-model.md) 和 [本地处理机制](docs/zh-CN/product/how-local-processing-works.md)。

## 本地运行

```bash
corepack enable
pnpm install
pnpm dev
```

构建并检查：

```bash
pnpm check
```

浏览器回归测试（首次运行需执行 `pnpm exec playwright install chromium`）：

```bash
pnpm test:e2e
pnpm test:e2e:base
```

本地文件脱敏：

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
```

启动本地 MCP server：

```bash
pnpm mcp
```

## 部署

构建 Studio 静态应用：

```bash
pnpm build
```

静态输出位于 `apps/studio/dist/`。

GitHub Pages 项目站点：

```bash
VITE_BASE_PATH=/<repo-name>/ pnpm build
cp apps/studio/dist/index.html apps/studio/dist/404.html
```

仓库包含 `.github/workflows/pages.yml`，会在 `main` 上自动执行。参见 [GitHub Pages 部署](docs/zh-CN/deployment/github-pages.md)。

## 官方版本与自部署

源代码开源且可自部署。

公开自部署版本必须使用自己的品牌，不得暗示自己是官方托管版本。参见 [商标](TRADEMARK.zh-CN.md)。

## 贡献

欢迎贡献新规则、误报报告、漏报报告、UI 改进、文档，以及已经移除敏感值的真实示例。

参见 [贡献指南](CONTRIBUTING.zh-CN.md) 和 [规则编写](docs/zh-CN/development/rule-authoring.md)。

## 安全

不要在公开 issue 中报告安全问题。参见 [安全](SECURITY.zh-CN.md)。

MaskRail 可以降低意外泄露风险，但无法保证完美检测。发布前请始终复查导出内容。

## Roadmap

- 更好的规则调优和示例。
- 更多开发者专用规则包。

## 许可证

AGPL-3.0-only。参见 [LICENSE](LICENSE)。中文说明见 [许可证](docs/zh-CN/legal/license.md)。
