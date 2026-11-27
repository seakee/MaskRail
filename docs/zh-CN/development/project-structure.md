# 项目结构

MaskRail 是一个 pnpm workspace，包含一个浏览器应用和多个本地优先 package。

产品行为和面向用户的能力边界见 [功能能力](../product/capabilities.md)。这里聚焦代码布局和依赖流向。

## Workspace 布局

- `apps/studio`：Vite React 应用，提供浏览器本地日志和规则工作流。
- `packages/core`：纯 TypeScript 扫描、风险、掩码和脱敏引擎。
- `packages/rules`：内置规则包和规则专用替换逻辑。
- `packages/local-files`：CLI 和 MCP 共用的本地文本文件适配器。
- `packages/cli`：本地文件扫描和脱敏的命令行入口。
- `packages/mcp`：面向 Agent 的 JSON-RPC MCP 风格本地文件工具。
- `docs`：仓库文档，也为 Studio 文档主题提供内容依据。
- `scripts`：构建辅助脚本，例如生成带版本预缓存清单的 `generate-service-worker.mjs`。
- `tests/e2e`：Playwright 浏览器端到端与 GitHub Pages 子路径回归测试。
- `skills/codex`：面向 Agent 的本地安全脱敏工作流 skill。

## 依赖流向

依赖应该保持单向：

```txt
apps/studio -> packages/core, packages/rules
packages/rules -> packages/core
packages/local-files -> packages/core, packages/rules
packages/cli -> packages/local-files
packages/mcp -> packages/local-files
```

`packages/core` 应保持浏览器安全，并且不依赖 Node。`packages/local-files`、`packages/cli` 和 `packages/mcp` 是 Node 专属边界。

## Studio 代码组织

- `src/App.tsx`：应用外壳、导航状态、SEO 元数据和页脚。
- `src/routes.tsx`：懒加载页面导入和路由元数据。
- `src/components`：链接、页头、提示和命中列表等共享 UI。
- `src/content`：适合从渲染组件外维护的静态页面数据。
- `src/features`：功能专属 helper 和 hook，并配套聚焦测试。
- `src/pages`：路由级页面组件（含 `NotFoundPage`）。
- `src/i18n`：支持的 locale 和消息目录。
- `src/utils`：剪贴板、下载和本地 UTF-8 文本文件读取等小型浏览器工具。
- `sw.template.js`：Service Worker 模板，构建期注入版本哈希与静态资源预缓存清单。

## 常用命令

在仓库根目录运行：

```bash
pnpm dev
pnpm lint
pnpm test
pnpm build
pnpm check
pnpm test:e2e
pnpm test:e2e:base
```

发布或打开 pull request 前先运行 `pnpm check`。
