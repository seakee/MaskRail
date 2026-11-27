# GitHub Pages 部署

GitHub Pages 是 MaskRail Studio 默认的公开托管目标。同一个静态应用会提供浏览器工具和应用内文档。

## 仓库设置

1. 在 GitHub 打开仓库。
2. 进入 **Settings** -> **Pages**。
3. 将 **Build and deployment** source 设置为 **GitHub Actions**。
4. 推送到 `main`，或手动运行 `Deploy Pages` workflow。

## Workflow 做了什么

仓库包含 `.github/workflows/pages.yml`。

每次部署时，workflow 会：

- 使用 pnpm 安装依赖并安装 Playwright Chromium；
- 运行 `pnpm test:e2e` 与 `pnpm test:e2e:base` 浏览器回归测试；
- 将 `VITE_BASE_PATH` 设置为仓库名，以适配项目型 Pages URL；
- 将 `VITE_MASKRAIL_GITHUB_URL` 设置为当前仓库；
- 运行 `pnpm check`（类型检查、单元测试、构建 Vite 应用并生成带版本预缓存清单的 `sw.js`）；
- 将 `index.html` 复制为 `404.html`，作为客户端路由 fallback；
- 上传 `apps/studio/dist/` 作为 Pages artifact；
- 使用官方 GitHub Pages action 部署 artifact。

## 项目站点 URL

对于如下项目站点：

```txt
https://<owner>.github.io/<repo-name>/
```

使用：

```bash
VITE_BASE_PATH=/<repo-name>/ pnpm build
```

workflow 会通过 `${{ github.event.repository.name }}` 自动设置。

## 自定义域名

如果部署在自定义根域名，使用：

```bash
VITE_BASE_PATH=/ pnpm build
```

如果域名由 GitHub Pages 管理，请将 `CNAME` 文件加入 Pages artifact，或在仓库设置中配置自定义域名。

## 深层链接

MaskRail 使用客户端路由。GitHub Pages 不会把所有路由重写到 `index.html`，所以 workflow 会添加 fallback：

```bash
cp apps/studio/dist/index.html apps/studio/dist/404.html
```

这样直接打开 `/docs/github-pages` 这类路径时，也能加载 React 应用。

## 本地验证

```bash
pnpm build
test -f apps/studio/dist/index.html
cp apps/studio/dist/index.html apps/studio/dist/404.html
test -f apps/studio/dist/404.html
```

预览构建结果并检查：

- `/docs`
- `/docs/github-pages`
- `/how-local-processing-works`
- `/self-hosting`
