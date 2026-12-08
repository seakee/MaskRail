# 项目结构

MaskRail 是一个 pnpm workspace，包含两个静态站点应用（Studio 与文档站）以及多个本地优先功能包。

产品行为和面向用户的能力边界见 [功能能力](../product/capabilities.md)。这里聚焦代码布局和依赖流向。

## Workspace 布局

- `apps/studio`：Vite React 应用，提供浏览器本地日志脱敏、图片手动打码、PDF 视觉脱敏与规则测试工作流。
- `apps/docs`：独立静态文档站构建器，直接读取 `docs/` 源文件生成中英双语文档站（`doc.maskrail.com`）。
- `packages/core`：纯 TypeScript 文本扫描、风险、掩码和脱敏引擎。
- `packages/rules`：内置规则包和规则专用替换逻辑。
- `packages/image-redactor-core`：零外部依赖的纯像素与 Canvas 本地图片打码核心包（黑框、马赛克、3 轮盒式模糊、历史栈与 EXIF 剥离导出）。
- `packages/pdf-redactor-core`：PDF 归一化页坐标、文件/页数安全守卫、页级隔离与基于 `pdf-lib` 的空白 PDF 逐页栅格重建核心包。
- `packages/local-files`：CLI 和 MCP 共用的本地文本文件适配器。
- `packages/cli`：本地文件扫描和脱敏的命令行入口。
- `packages/mcp`：面向 Agent 的 JSON-RPC MCP 风格本地文件工具。
- `docs`：中英双语 Markdown 文档唯一事实源，同时服务于仓库阅读与 `apps/docs` 独立文档站构建。
- `scripts`：构建辅助脚本，例如生成带版本预缓存清单的 `generate-service-worker.mjs`。
- `tests/e2e`：Playwright 浏览器端到端与 GitHub Pages 子路径回归测试。
- `skills/maskrail-local-redaction`：面向 AI 编程助手的跨平台本地安全脱敏工作流 Skill（`SKILL.md`）。

## 依赖流向

依赖应该保持单向：

```txt
apps/studio -> packages/core, packages/rules, packages/image-redactor-core, packages/pdf-redactor-core
apps/docs -> docs/
packages/rules -> packages/core
packages/pdf-redactor-core -> packages/image-redactor-core
packages/local-files -> packages/core, packages/rules
packages/cli -> packages/local-files
packages/mcp -> packages/local-files
```

`packages/core`、`packages/rules`、`packages/image-redactor-core` 与 `packages/pdf-redactor-core` 保持浏览器安全且不依赖 Node。`packages/local-files`、`packages/cli` 和 `packages/mcp` 是 Node 专属边界。

## Studio 代码组织

- `src/App.tsx`：应用外壳、导航状态、SEO 元信息与页脚。
- `src/routes.tsx`：懒加载页面入口与路由元信息定义。
- `src/components`：链接、页头、提示条与命中列表等共享组件。
- `src/content`：独立于渲染组件维护的静态页面数据。
- `src/features`：按功能模块划分的辅助逻辑、React Hook 与配套单元测试。
- `src/pages`：路由级页面组件（含 `NotFoundPage`）。
- `src/i18n`：多语言配置与词条目录。
- `src/utils`：剪贴板、本地下载及 UTF-8 文本文件读取等浏览器工具函数。
- `sw.template.js`：Service Worker 模板，构建期注入版本哈希与静态资源预缓存清单。

## 常用命令

在仓库根目录运行：

```bash
pnpm dev
pnpm lint
pnpm test
pnpm build
pnpm dev:docs
pnpm build:docs
pnpm check
pnpm test:e2e
pnpm test:e2e:base
```

发布或打开 pull request 前先运行 `pnpm check`。
