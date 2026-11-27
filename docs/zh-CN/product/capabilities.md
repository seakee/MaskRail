# 功能能力

MaskRail 提供面向开发者日志、配置片段、请求转储和支持文件的本地优先文本脱敏。本文说明每个工具能做什么，以及会生成什么输出。

## 快速了解

| 需求 | 使用 | 得到什么 |
| --- | --- | --- |
| 分享前清理文本 | Log Sanitizer、CLI、MCP、Rule Tester | 脱敏文本、掩码预览和摘要计数 |
| 检查或扩展检测规则 | Rule Tester 和规则文档 | 规则包结果、示例和脱敏预览 |
| 在自动化流程里使用 MaskRail | CLI 和 MCP | 基于本地文件路径的安全工作流 |
| 避免助手接触原始内容 | MCP 工具 | 基于路径和脱敏输出的工作流 |

## 文本脱敏

文本脱敏能力在 Studio、CLI、MCP 和 Rule Tester 之间共享。

- `packages/core` 负责扫描文本、处理重叠命中、创建稳定占位符，并应用启用的脱敏。
- `packages/rules` 提供内置规则包和规则专用替换逻辑。

默认规则覆盖开发者工作流中常见的泄露模式：API key、Bearer token、JWT、Cookie、Authorization header、私钥、GitHub token、AI 服务 key、云凭据、Stripe key、Webhook URL、数据库 URL、Redis URL、邮箱、IP、路径、账号 ID、域名、时间戳、版本号、疑似支付卡号和中国本地身份格式。

重复值会得到相同占位符，因此脱敏后的日志仍可阅读，同时不会保留秘密。规则发生重叠时，MaskRail 会优先选择风险更高、更具体的命中。

## 浏览器工具

### Log Sanitizer

Log Sanitizer 适合处理粘贴的日志、调用栈、配置、请求转储和支持片段。你也可以导入不超过 5 MiB 的本地 UTF-8 文本文件。你可以选择规则包、复查命中、开关单个命中、预览脱敏结果，并导出文本或 Markdown。

原始文本留在浏览器标签页中。导出文件通过浏览器下载 API 在本地生成。

### Rule Tester

Rule Tester 用于理解和调整检测行为。它展示规则包、示例、命中和脱敏预览，所有处理都留在浏览器中。

## 本地自动化

### CLI

当你想从 shell、本地脚本或 CI 中执行脱敏时，使用 CLI：

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs
```

CLI 读取本地 UTF-8 文件，写入脱敏输出，并打印 JSON 摘要。它拒绝覆盖输入文件，且只有显式允许 overwrite 时才替换已有输出。

### MCP

当助手需要处理本地文件、但不应看到原始内容时，使用 MCP。服务暴露：

- `scan_file`
- `redact_file`
- `list_rule_packs`

响应包含路径、计数和摘要，不包含原始命中值。需要限制可访问目录时，设置 `MASKRAIL_ALLOWED_ROOTS`。

## 当前限制

- 检测基于规则，可能漏掉秘密。
- 浏览器版本只接受 UTF-8 文本文件；大文件应优先使用 CLI。
- CLI 和 MCP 当前面向 UTF-8 文本文件，不处理二进制包。
- 姓名、地址等宽泛个人信息刻意保守处理，以降低误报。

## 相关文档

- [项目结构](../development/project-structure.md)
- [规则覆盖](../development/rule-coverage.md)
- [规则编写](../development/rule-authoring.md)
- [CLI](../tools/cli.md)
- [MCP](../tools/mcp.md)
- [隐私模型](./privacy-model.md)
