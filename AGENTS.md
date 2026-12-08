# Public Agent Instructions

本文适用于 `public/` 开源版代码库。即使新会话直接从 `public/` 启动，也必须按本文建立上下文。

## 会话起点

先读取：

1. 当前用户请求。
2. 本文件。
3. [README.zh-CN.md](README.zh-CN.md)。
4. [README.md](README.md)。
5. [docs/zh-CN/development/project-structure.md](docs/zh-CN/development/project-structure.md)。
6. 上级 Git 工作流：`../plan/git-workflow.md`。
7. 上级源码保管规则：`../plan/source-custody-policy.md`、`../plan/reference/README.md`。
8. 上级工作区计划：`../plan/README.md`、`../plan/execution-task-table.md`、`../plan/open-source-roadmap.md`。
9. 当前代码实现。

如果无法访问上级 `plan/`，先说明限制，再以本目录 README 和代码为准。

## 定位

`public/` 是开源版核心代码库，对应：

```txt
git@github.com:seakee/MaskRail.git
```

它只承载已经开源或当前开源里程碑准备公开的能力。商业主站、商业 UI、SEO、转化文案、账号、计费、团队、云端处理、企业能力不得放入本目录。

## Git 工作流

在完整工作区中，`public/` 是根仓 `git@github.com:seakee/maskrail-workspace.git` 的子目录，也是开源仓的 subtree split 输入。

硬性规则：

- 日常开发和提交在根工作区完成，不在 `split/public-main` 上改代码。
- 开源仓 `main` 只接收根工作区生成的 `public/` split 输出。
- 未经用户明确批准，不执行 `git push public ...`。
- 如果当前会话位于独立开源仓而无法访问 `../plan/`，只按开源仓边界处理本目录，不推断商业仓或根仓状态。
- 涉及远端、发布、部署或 split 时，优先回到根工作区并读取 `../plan/git-workflow.md`。

## 当前开源阶段

当前主线来自 `../plan/execution-task-table.md`：

- M0：目录治理、仓库初始化与分支保护/安全策略（已完成）。
- M1：文本脱敏开源 MVP、`https://seakee.github.io/MaskRail/` 与 `v0.1.0` 发布（已完成）。
- M3：`MR-M3-01`~`06` 建设并上线 `doc.maskrail.com` 文档站（下一项与本目录直接相关的里程碑）。
- M4：图片打码 MVP（`v0.2.0`），后续阶段。
- M5：PDF 脱敏打码 MVP（`v0.3.0`），后续阶段。

M1 首版开源目标：

- `packages/core`
- `packages/rules`
- `packages/local-files`
- `packages/cli`
- `packages/mcp`
- 最小 Log Sanitizer 页面
- 文本脱敏、自部署、CLI/MCP、规则文档

M1 首版只承载文本脱敏能力。图片打码与 PDF 脱敏打码属于后续开源里程碑，不得在本目录恢复为已发布能力。

如果需要删除、裁剪或迁移任何未开源能力，先检查并更新 `../plan/reference/`。没有参考源码归档或恢复审计时，不要直接删除能力实现。

## 工程结构

当前 pnpm workspace：

- `apps/studio`：Vite React 浏览器工作台。
- `packages/core`：扫描、风险、掩码和脱敏引擎。
- `packages/rules`：内置规则包和替换逻辑。
- `packages/local-files`：CLI/MCP 共用本地文本文件适配器。
- `packages/cli`：命令行入口。
- `packages/mcp`：Agent 本地文件工具。
- `skills/maskrail-local-redaction`：跨平台 Agent 安全脱敏工作流 Skill。
- `docs`：开源文档。

依赖流向必须保持单向：

```txt
apps/studio -> packages/core, packages/rules
packages/rules -> packages/core
packages/local-files -> packages/core, packages/rules
packages/cli -> packages/local-files
packages/mcp -> packages/local-files
```

`packages/core` 必须保持浏览器安全，不依赖 Node。

## 开发规则

- 开发请求必须先只读分析、出计划、等用户确认，再执行。
- 文件编辑使用 `apply_patch`。
- 不要把商业能力引入 `public/`。
- 不要在 M1 未完成前公开宣传图片/PDF 实现为开源能力。
- 未开源能力参考源码不放在 `public/` 长期暂存；归档位置是 `../plan/reference/`。
- CLI/MCP 不应返回原始敏感命中值。
- 不要把真实敏感内容写入测试、文档或对话。

## 常用命令

安装：

```bash
pnpm install
```

开发：

```bash
pnpm dev
```

验证：

```bash
pnpm check
```

CLI：

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
```

MCP：

```bash
pnpm mcp
```

## 发布与部署

- 开源演示站来源必须是本目录。
- 在根工作区中，开源演示站发布来源是 `public/` 的 split 输出，而不是手工维护的 split 分支。
- Cloudflare Pages 推荐配置：Root directory `.`，Build command `pnpm build`，Output `apps/studio/dist`。
- GitHub Pages workflow 位于 `.github/workflows/pages.yml`，后续是否保留以计划为准。
- PR 校验 workflow 位于 `.github/workflows/ci.yml`，输出必需状态检查 `verify`。
- npm 核心包发布 workflow 位于 `.github/workflows/publish-packages.yml`（绑定 `npm-publish` 环境，通过 OIDC Trusted Publishing 发布 `@maskrail/core` 与 `@maskrail/rules`）。
- 每次发布前执行 `pnpm check`。
