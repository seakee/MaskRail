# Public Claude Instructions

Claude 从 `public/` 启动时，按本文理解当前目录。

## 必读上下文

1. 当前用户请求。
2. 本文件。
3. [AGENTS.md](AGENTS.md)。
4. [README.zh-CN.md](README.zh-CN.md)。
5. [docs/zh-CN/development/project-structure.md](docs/zh-CN/development/project-structure.md)。
6. `../plan/execution-task-table.md`。
7. `../plan/open-source-roadmap.md`。

## 本目录职责

`public/` 是开源仓 `git@github.com:seakee/MaskRail.git` 的内容来源。

只允许放：

- 已开源能力。
- 当前开源里程碑准备公开的能力。
- 开源文档、许可证、安全、隐私、商标、贡献说明。
- 最小可部署演示应用。

禁止放：

- 商业主站页面。
- 商业样式、SEO、落地页、转化文案。
- 账号、计费、团队、云端队列、企业审计等商业闭源能力。

## 当前阶段

首版公开目标是 M1 文本脱敏 MVP。不要因为当前代码已有图片/PDF 页面，就默认它们可以进入首版公开范围。图片打码是 M4，PDF 脱敏打码是 M5。

当前与本目录直接相关的优先任务：

- `MR-M0-04` 初始化 `public/` 远程仓库。
- `MR-M1-01` 盘点 `public/` 当前能力。
- `MR-M1-02` 到 `MR-M1-06` 收敛文本脱敏开源 MVP。
- `MR-M1-07` 配置开源演示站自动部署。

## 执行规则

- 新增、修改、修复前先计划并等确认。
- 编辑文件用 patch。
- 保持包边界：`core` 浏览器安全，Node 能力留在 `local-files`、`cli`、`mcp`。
- 文档要与当前开源阶段一致。
- 处理敏感示例时只使用已脱敏样本。

## 验证

本目录基线验证：

```bash
pnpm check
```

本地运行：

```bash
pnpm dev
```
