# MaskRail

[English](README.md) · [**在线使用（maskrail.com）**](https://www.maskrail.com/zh-cn/) · [图片打码](https://www.maskrail.com/zh-cn/image/) · [PDF 脱敏](https://www.maskrail.com/zh-cn/pdf/) · [在线文档](https://doc.maskrail.com/zh-CN/) · [开源演示](https://seakee.github.io/MaskRail/)

[![Release](https://img.shields.io/github/v/release/seakee/MaskRail)](https://github.com/seakee/MaskRail/releases)
[![CI](https://github.com/seakee/MaskRail/actions/workflows/ci.yml/badge.svg)](https://github.com/seakee/MaskRail/actions/workflows/ci.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)

**MaskRail** 是一个本地优先的**文本、图片与 PDF 脱敏工具集**，用于在将日志、`.env` 配置、报错堆栈、排障截图或文档发给 AI、同事或工单前，先在本地移除敏感信息。

所有检测、像素打码与 PDF 重建都在你的浏览器或本地终端内完成，不要求登录账号，也不会上传任何待处理内容。

> 发布前，先脱敏。

## 5 秒看懂脱敏效果

原始日志片段：

```text
Authorization: Bearer mr_demo_token_998877665544
DATABASE_URL=postgres://app:DemoPass99@10.24.8.15:5432/orders
2026-12-08 ERROR Request from 203.0.113.42 (alice@example.com) failed at /Users/alice/app/server.ts:48
```

经过 MaskRail 本地脱敏后：

```text
Authorization: [REDACTED_AUTHORIZATION_1]
DATABASE_URL=[REDACTED_DATABASE_URL_1]
2026-12-08 ERROR Request from 203.0.x.x (a***@example.com) failed at /Users/[USER]/app/server.ts:48
```

## 在线使用还是自部署？

| 使用场景 | 推荐入口 | 说明 |
| --- | --- | --- |
| **直接免部署在线使用** | **[www.maskrail.com](https://www.maskrail.com/zh-cn/)**（[文本](https://www.maskrail.com/zh-cn/) · [图片](https://www.maskrail.com/zh-cn/image/) · [PDF](https://www.maskrail.com/zh-cn/pdf/)） | 官方免费浏览器工具站，基于本仓库开源核心包构建，0 数据上传，提供即贴即脱敏、平滑模糊/均分马赛克、PDF 缩略图与全屏精修体验 |
| **验证开源参考实现 / 内网自部署** | **[开源演示站](https://seakee.github.io/MaskRail/)** / 本仓库 `apps/studio` | 开源最小参考前端，支持 GitHub Pages、静态托管或内网部署 |
| **查阅完整双语文档** | **[doc.maskrail.com](https://doc.maskrail.com/zh-CN/)** | 由本仓库 `docs/` 源文件直接构建的双语技术与安全文档 |
| **嵌入项目 / CLI / AI Agent** | 下方 **npm 核心包**、`packages/cli`、`packages/mcp` | 在脚本、CI 流水线、前端应用或 MCP 客户端中直接复用脱敏引擎 |

## 你可以用它做什么

- **文本与日志脱敏**：清理日志、调用栈、`.env` 文件、W3C HAR 1.2 抓包、请求转储、JSON、YAML、Docker Compose 片段与支持包。内置 20 组规则包（116 条高精规则），覆盖 13 组全球通用安全规则（AI 厂商、GitHub/GitLab/npm/PyPI/PlanetScale/Neon/Grafana/Postman/SaaS、AWS/Azure/GCP/阿里云/腾讯云/Supabase/Vercel/Vault/Doppler、Stripe、Webhook、数据库 / Redis、K8s、Nginx、`.env`、HAR 1.2 / Web）及 7 组按语言/区域默认适配并带数学校验的个人敏感信息规则包（`china`、`pii-us`、`pii-eu-uk`、`pii-jp`、`pii-kr`、`pii-tw`、`pii-latam`）。
- **本地图片打码**：在浏览器本地手动画框打码截图（黑框、马赛克、模糊），导出时自动重建像素并剥离 EXIF、GPS 与内嵌缩略图。
- **本地 PDF 脱敏与重建**：逐页预览并手动打码 PDF，导出时从空白文档写入全新纯图像页，移除原始可选中文本层、字体、注释、表单与文档元数据。
- **规则测试与自动化**：在规则测试器中验证自定义规则，或通过 CLI 与本地 MCP Server 在终端、CI 和 AI 编程助手中脱敏本地文件（仅返回路径、计数与摘要，不输出原始敏感值）。

详见 [功能能力](docs/zh-CN/product/capabilities.md) 与 [规则覆盖](docs/zh-CN/development/rule-coverage.md)。

## npm 核心包与代码集成

核心引擎已发布至 npm（协议 `AGPL-3.0-only`），可直接在浏览器或 Node.js 项目中引用：

| 包名 | 说明 | npm |
| --- | --- | --- |
| `@maskrail/core` | 文本扫描、重叠消歧与占位符替换引擎 | [![npm](https://img.shields.io/npm/v/@maskrail/core)](https://www.npmjs.com/package/@maskrail/core) |
| `@maskrail/rules` | 20 组开箱即用的规则包（116 条高精规则，覆盖全球开发凭据、HAR 1.2 抓包与区域数学校验 PII） | [![npm](https://img.shields.io/npm/v/@maskrail/rules)](https://www.npmjs.com/package/@maskrail/rules) |
| `@maskrail/image-redactor-core` | 零外部依赖的纯像素与 Canvas 图片打码引擎 | [![npm](https://img.shields.io/npm/v/@maskrail/image-redactor-core)](https://www.npmjs.com/package/@maskrail/image-redactor-core) |
| `@maskrail/pdf-redactor-core` | PDF 归一化坐标、页级隔离与空白 PDF 逐页重建引擎 | [![npm](https://img.shields.io/npm/v/@maskrail/pdf-redactor-core)](https://www.npmjs.com/package/@maskrail/pdf-redactor-core) |
| `@maskrail/local-files` | CLI / MCP 共用的本地文件脱敏与目录边界校验库 | [![npm](https://img.shields.io/npm/v/@maskrail/local-files)](https://www.npmjs.com/package/@maskrail/local-files) |
| `@maskrail/cli` | 一行 `npx` 本地日志文件扫描与脱敏命令行工具 | [![npm](https://img.shields.io/npm/v/@maskrail/cli)](https://www.npmjs.com/package/@maskrail/cli) |
| `@maskrail/mcp` | 本地 stdio MCP 服务（文件路径脱敏，0 原文入上下文） | [![npm](https://img.shields.io/npm/v/@maskrail/mcp)](https://www.npmjs.com/package/@maskrail/mcp) |

一行运行 CLI、MCP 与安装 Agent Skill（Node.js >= 20）：

```bash
# 命令行本地脱敏（不打印原始敏感值）
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log

# 安装跨平台 Agent Skill（Claude Code / Codex / Cursor）
npx skills add seakee/MaskRail
```

MCP 客户端配置（`mcp.json` —— 完整 Claude Code / Codex TOML / VS Code / OpenCode 写法见 [MCP 接入指南](docs/zh-CN/tools/mcp.md)，或直接把 [`doc.maskrail.com/zh-CN/agent-setup.md`](https://doc.maskrail.com/zh-CN/agent-setup.md) 交给 AI 助手自动配置）：

```json
{
  "mcpServers": {
    "maskrail": {
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"]
    }
  }
}
```

TypeScript / JavaScript SDK 快速集成：

```bash
pnpm add @maskrail/core @maskrail/rules
```

```ts
import { redactText, scanText } from '@maskrail/core'
import { getRulesFromPacks } from '@maskrail/rules'

const raw = 'Authorization: Bearer mr_demo_token_998877665544'
const findings = scanText(raw, getRulesFromPacks())
const { output } = redactText(raw, findings)
// => Authorization: [REDACTED_AUTHORIZATION_1]
```

## 文档

完整中英双语文档站已上线：**[doc.maskrail.com](https://doc.maskrail.com)**（由 `apps/docs` 直接从 `docs/` 源文件构建），浏览器应用 Studio 内也保留了 `/docs` 阅读区：

- [在线文档 — 简体中文](https://doc.maskrail.com/zh-CN/)（[Markdown 源文件](docs/zh-CN/)）
- [Online Docs — English](https://doc.maskrail.com/en/)（[Markdown source](docs/en/)）

常用入口：

- [自部署指南](docs/zh-CN/deployment/self-hosting.md) · [GitHub Pages 部署](docs/zh-CN/deployment/github-pages.md)
- [图片打码](docs/zh-CN/tools/image-redactor.md) · [PDF 脱敏](docs/zh-CN/tools/pdf-redactor.md)
- [CLI 工具](docs/zh-CN/tools/cli.md) · [MCP 服务](docs/zh-CN/tools/mcp.md) · [Agent Skill](docs/zh-CN/tools/agent-skill.md) · [Agent 自动配置](docs/zh-CN/tools/agent-setup.md)
- [规则编写](docs/zh-CN/development/rule-authoring.md) · [隐私模型](docs/zh-CN/product/privacy-model.md)

## 项目结构

MaskRail 是一个 monorepo，包含以下主要应用与工具入口：

- `apps/studio`：开源浏览器工作台，提供日志脱敏、图片手动打码、PDF 视觉脱敏与规则测试。
- `apps/docs`：独立双语静态文档站构建器（`doc.maskrail.com`）。
- `packages/cli` 与 `packages/mcp`：面向 shell、CI 与本地 AI Agent 的文件路径脱敏工具（`@maskrail/cli`、`@maskrail/mcp`）。
- `skills/maskrail-local-redaction`：面向 AI 编程助手的跨平台本地脱敏 Skill（`SKILL.md`）。

共享包：

- `packages/core`：文本扫描和脱敏引擎（`@maskrail/core`）。
- `packages/rules`：内置规则包（`@maskrail/rules`）。
- `packages/image-redactor-core`：零外部依赖的纯像素与 Canvas 图片打码引擎（`@maskrail/image-redactor-core`）。
- `packages/pdf-redactor-core`：PDF 归一化坐标、页级区域隔离与空白 PDF 逐页栅格重建引擎（`@maskrail/pdf-redactor-core`）。
- `packages/local-files`：CLI 和 MCP 共用的本地文件适配器（`@maskrail/local-files`）。
包边界和依赖流向见 [项目结构](docs/zh-CN/development/project-structure.md)。

## 隐私模型

MaskRail 遵循一个简单原则：原始内容只留在浏览器运行时或本地文件中。

- Studio 在浏览器本地处理文本、图片与 PDF 输入（PDF 渲染 Worker 随应用本地打包，无外部 CDN 请求）。
- CLI 和 MCP 工具只返回文件路径、命中数量和摘要，不返回原始敏感值。
- Service Worker 只缓存同源静态应用资源。
- MaskRail 不会把用户待脱敏内容写入 `localStorage`。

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

源代码开源且可自部署。官方在线托管版本运行于 **[www.maskrail.com](https://www.maskrail.com/zh-cn/)**。

公开自部署版本必须使用自己的品牌，不得暗示自己是官方托管版本。参见 [商标](TRADEMARK.zh-CN.md)。

## 贡献

欢迎贡献新规则、误报报告、漏报报告、UI 改进、文档，以及已经移除敏感值的真实示例。

参见 [贡献指南](CONTRIBUTING.zh-CN.md) 和 [规则编写](docs/zh-CN/development/rule-authoring.md)。

## 安全

不要在公开 issue 中报告安全问题。参见 [安全](SECURITY.zh-CN.md)。

MaskRail 可以降低意外泄露风险，但无法保证完美检测。发布前请始终复查导出内容。

## 许可证

AGPL-3.0-only。参见 [LICENSE](LICENSE)。中文说明见 [许可证](docs/zh-CN/legal/license.md)。
