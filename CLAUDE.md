# Public Claude Instructions

Claude 从 `public/` 启动时，按本文理解当前目录。

## 必读上下文

1. 当前用户请求。
2. 本文件。
3. [AGENTS.md](AGENTS.md)。
4. [README.zh-CN.md](README.zh-CN.md)。
5. [docs/zh-CN/development/project-structure.md](docs/zh-CN/development/project-structure.md)。
6. `../plan/git-workflow.md`。
7. `../plan/source-custody-policy.md`。
8. `../plan/reference/README.md`。
9. `../plan/execution-task-table.md`。
10. `../plan/open-source-roadmap.md`。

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

## Git 工作流

`public/` 在完整工作区中是开源仓 split 输入，不是独立开发源头。

- 根工作区是事实源，日常开发和提交回到根工作区完成。
- `split/public-main` 是生成分支，只用于推送到 `git@github.com:seakee/MaskRail.git` 的 `main`。
- 不在 split 分支手工补代码，不把 split 分支合回根工作区。
- 没有用户明确批准，不推送开源远端，不创建 release，不改部署配置。
- 如果当前处于独立开源仓且无法访问上级 `plan/`，先说明上下文缺失，再按开源仓本身规则执行。

## 当前阶段

M1 首版只承载文本脱敏 MVP。图片打码（M4）与 PDF 脱敏打码（M5）已裁剪并记录到 `../plan/reference/`，不得在本目录恢复为已发布能力。

删除、裁剪或迁移未开源能力前，必须先按 `../plan/source-custody-policy.md` 归档到 `../plan/reference/`，或确认已有恢复审计和重建笔记。

当前与本目录直接相关的状态与后续任务：

- M1（文本脱敏 MVP、`https://seakee.github.io/MaskRail/` 与 `v0.1.0`）已完成。
- 下一项与本目录直接相关：`MR-M3-01`~`06` 建设并上线 `doc.maskrail.com` 文档站，随后按路线图推进 M4/M5。

## 执行规则

- 新增、修改、修复前先计划并等确认。
- 编辑文件用 patch。
- 保持包边界：`core` 浏览器安全，Node 能力留在 `local-files`、`cli`、`mcp`。
- 文档要与当前开源阶段一致。
- 未开源能力参考源码不在 `public/` 长期保管。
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
