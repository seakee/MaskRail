# MaskRail MCP

MaskRail MCP（`@maskrail/mcp`）是一个本地 stdio Model Context Protocol 服务，让 AI 编程助手（Claude Code、Cursor、Codex、Windsurf 等）通过**本地文件路径**扫描或脱敏 UTF-8 文本文件，避免把原始日志和密钥送进对话上下文。

## 快速配置（一行 `npx`，Node.js >= 20）

在你的 MCP 客户端配置文件中加入：

```json
{
  "mcpServers": {
    "maskrail": {
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"],
      "env": {
        "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
      }
    }
  }
}
```

> `MASKRAIL_ALLOWED_ROOTS` 为可选项，支持按当前系统路径分隔符（macOS / Linux 用 `:`，Windows 用 `;`）配置一个或多个允许访问的根目录，并会解析真实路径防止符号链接越界。

在开源仓库内本地开发调试时，也可以直接启动：

```bash
pnpm mcp
```

## 暴露的工具

| 工具名 | 只读标记 | 说明 |
| --- | --- | --- |
| `scan_file` | `readOnlyHint: true` | 扫描本地 UTF-8 文本文件，仅返回命中数量、风险级别与规则摘要 |
| `redact_file` | `readOnlyHint: false` | 将脱敏后的文本写入新的 `outputPath` 并返回摘要；默认拒绝覆盖原文件或已有目标（除非传入 `overwrite: true`） |
| `list_rule_packs` | `readOnlyHint: true` | 列出内置规则包 ID、名称、默认状态与规则数 |

## 隐私与协议说明

- **不返回原始敏感值**：所有工具接收本地文件路径而非原始文本，返回体仅包含路径、计数和规则摘要。
- **协议兼容性**：采用标准换行分隔 JSON-RPC 2.0 over stdio，支持 `initialize`（兼容 `2024-11-05`、`2025-03-26`、`2025-06-18`、`2025-11-25` 协议版本协商）、`tools/list`、`tools/call` 与 `ping`。
- **规范错误处理**：路径越界、文件不存在、目标文件已存在等工具级校验错误会返回标准 MCP `{ isError: true, content: [...] }`，便于模型安全识别并修正调用，而不会导致服务端异常退出。
- **推荐搭配 Skill**：配合 [Agent Skill（`maskrail-local-redaction`）](./agent-skill.md) 使用，可进一步约束助手先调用本地脱敏再分析问题。
