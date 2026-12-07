# 自部署指南

MaskRail 以静态浏览器应用的形式发布。构建完成后，可以部署到 GitHub Pages、Cloudflare Pages、Vercel、Netlify、内部静态托管服务，或任意简单 Web 服务器。

## 环境要求

- Node.js 22 或更新版本
- Corepack
- pnpm

## 本地运行

安装依赖：

```bash
corepack enable
pnpm install
```

启动 Studio：

```bash
pnpm dev
```

打开终端中显示的 Vite 本地 URL。

## 构建

```bash
pnpm build
```

静态输出写入 `apps/studio/dist/`。

如需单独构建中英双语开源文档站（写入 `apps/docs/dist/`）：

```bash
pnpm build:docs
```

如果部署在子路径，构建前设置 Vite base path：

```bash
VITE_BASE_PATH=/maskrail/ pnpm build
```

如果要在页头显示 GitHub 链接，设置：

```bash
VITE_MASKRAIL_GITHUB_URL=https://github.com/<owner>/<repo> pnpm build
```

## 常见托管平台

Cloudflare Pages：

- Build command: `pnpm build`
- Output directory: `apps/studio/dist`

Cloudflare Workers Static Assets（开源文档站 `apps/docs`）：

- Build command: `pnpm build:docs`
- Deploy command: `npx wrangler deploy --config apps/docs/wrangler.jsonc`
- Static assets directory: `apps/docs/dist`

Vercel：

- Framework preset: Vite
- Build command: `pnpm build`
- Output directory: `apps/studio/dist`

通用静态托管：

- 在本地或 CI 中构建。
- 托管 `apps/studio/dist/` 的内容。
- 如果托管平台支持，配置 SPA fallback。

## GitHub Pages

MaskRail 包含 `.github/workflows/pages.yml`，可用于 GitHub Pages。

仓库设置：

1. 打开 **Settings** -> **Pages**。
2. 将 **Build and deployment** source 设置为 **GitHub Actions**。
3. 推送到 `main`，或手动运行 `Deploy Pages` workflow。

对于 `https://<owner>.github.io/<repo-name>/` 这样的项目 Pages URL，Vite base path 必须匹配仓库路径：

```bash
VITE_BASE_PATH=/<repo-name>/ pnpm build
```

workflow 会自动使用仓库名设置该值。它也会将 `index.html` 复制为 `404.html`，让 `/docs/github-pages` 这类客户端路由可以直接访问。

完整部署模型见 [GitHub Pages 部署](./github-pages.md)。

## 验证本地处理

部署后，检查用户内容是否留在本地：

1. 打开浏览器 DevTools。
2. 使用 Network 面板。
3. 用示例内容运行每个工具。
4. 确认没有请求包含日志、文本文件内容或生成的脱敏输出。

静态 JS、CSS、worker 文件和 service worker 可能从同一部署源加载。

## 离线静态缓存

生产构建会生成带版本的 service worker 预缓存清单，缓存主 bundle、全部页面 chunk 和同源静态资源。首次在线加载完成后，应用可以离线刷新并打开已发布路由。

不要改为缓存用户日志、文本文件内容或生成的脱敏输出。

## Docker

本仓库暂不提供 Docker 镜像。如果需要，可以用你当前环境里的静态 Web 服务器托管 `apps/studio/dist/`。
