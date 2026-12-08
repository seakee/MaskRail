# 贡献指南

感谢你帮助改进 MaskRail。最有价值的贡献通常是范围清晰、可测试，并且不会引入真实敏感数据。

适合贡献的方向包括：

- 新脱敏规则
- 规则示例
- 误报修复
- 漏报修复
- UI 改进
- 文档
- 自部署指南

## 开发

在仓库根目录运行：

```bash
corepack enable
pnpm install
pnpm dev
```

本仓库是 pnpm monorepo：

- `apps/studio`：浏览器应用。
- `packages/core`：扫描和脱敏引擎。
- `packages/rules`：内置规则包。
- `packages/cli`：本地文本文件 CLI。
- `packages/mcp`：提供文件路径工具的本地 MCP 服务。
- `skills/maskrail-local-redaction`：跨平台 Agent 脱敏工作流 Skill（`SKILL.md`）。

工作区结构和依赖流向见 [项目结构](docs/zh-CN/development/project-structure.md)。产品能力地图见 [功能能力](docs/zh-CN/product/capabilities.md)。

运行检查：

```bash
pnpm check
```

## 规则贡献

参见 [规则编写](docs/zh-CN/development/rule-authoring.md)。

规则应该：

- 尽量保留诊断价值。
- 避免过宽的正则表达式。
- 包含示例。
- 包含应匹配值和重要非匹配值的测试。
- 不保存、不提交真实秘密。

## 能力变更

新增或修改面向用户的能力时，同步更新对应文档：

- `docs/zh-CN/product/capabilities.md` 和 `docs/en/product/capabilities.md`：能力行为、入口、输出和隐私边界。
- `README.zh-CN.md` 和 `README.md`：公开能力摘要变更。
- `docs/zh-CN/development/rule-coverage.md` 和 `docs/en/development/rule-coverage.md`：检测覆盖变更。

## 安全

不要在 issue、测试、文档、示例或 pull request 中包含真实秘密。

安全问题应私下报告。参见 [安全](SECURITY.zh-CN.md)。
