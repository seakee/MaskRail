# MaskRail MCP

MaskRail MCP（`@maskrail/mcp`）是一个本地 stdio Model Context Protocol 服务，让 AI 编程助手通过**本地文件路径**扫描或脱敏 UTF-8 文本文件，避免原始日志、`.env` 配置和密钥进入对话上下文。

> 想让你的 AI 编程助手自动完成检测、配置与自检？直接把 **[Agent 自动安装配置指南](./agent-setup.md)**（纯 Markdown：`https://doc.maskrail.com/zh-CN/agent-setup.md`）发给它即可。

## 支持的 Harness 与快速接入（Node.js >= 20）

不同 AI 编程助手的配置文件格式和路径存在差异（例如 Codex 使用 TOML，OpenCode V2 使用 `mcp.servers`，旧版 `.vscode/mcp.json` 使用 `servers`）。请按你正在使用的客户端选择对应写法：

### Claude Code

推荐通过 CLI 一行添加（注意 `--env` 可接受多个 `KEY=value`，必须在 `--env` 与服务名之间放置其他选项，例如 `--transport stdio`）：

```bash
# 当前项目本地生效
claude mcp add --transport stdio maskrail -- npx -y @maskrail/mcp

# 限定允许访问的目录，并写入当前用户全局配置（或改为 --scope project 写入 .mcp.json）
claude mcp add \
  --env MASKRAIL_ALLOWED_ROOTS=/path/to/your/workspace \
  --transport stdio \
  --scope user \
  maskrail -- npx -y @maskrail/mcp

# 检查连接状态（或在交互会话中运行 /mcp）
claude mcp list
```

如需团队共享，也可直接写入项目根目录 `.mcp.json`（使用下方标准 `mcpServers` JSON）。

### OpenAI Codex（CLI / Desktop / IDE）

Codex CLI、Desktop 与 IDE 扩展共享同一份 `config.toml`（全局 `~/.codex/config.toml` 或受信任项目的 `.codex/config.toml`）。注意 `codex mcp add` 写入的是用户全局 `~/.codex/config.toml`；若只需项目级配置，请手动编辑 `.codex/config.toml`：

```bash
# CLI 一行添加到用户全局 ~/.codex/config.toml
codex mcp add maskrail -- npx -y @maskrail/mcp

# 或带目录白名单
codex mcp add maskrail \
  --env MASKRAIL_ALLOWED_ROOTS=/path/to/your/workspace \
  -- npx -y @maskrail/mcp

# 查看已配置的 MCP 服务（或在 TUI 中输入 /mcp）
codex mcp list
```

手动编辑全局 `~/.codex/config.toml` 或项目级 `.codex/config.toml` 时请使用 TOML 表格式：

```toml
[mcp_servers.maskrail]
command = "npx"
args = ["-y", "@maskrail/mcp"]

[mcp_servers.maskrail.env]
MASKRAIL_ALLOWED_ROOTS = "/path/to/your/workspace"
```

### Cursor

写入项目内 `.cursor/mcp.json` 或全局 `~/.cursor/mcp.json`：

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

### VS Code / GitHub Copilot

**Copilot 原生便携格式（推荐）**：写入工作区根目录 `.mcp.json` 或全局 `~/.copilot/mcp-config.json`（顶层键为 `mcpServers`）：

```json
{
  "mcpServers": {
    "maskrail": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"],
      "env": {
        "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
      },
      "tools": ["*"]
    }
  }
}
```

**旧版编辑器托管格式（`.vscode/mcp.json`）**：若仍需兼容编辑器托管的 `.vscode/mcp.json`，顶层键须为 `"servers"` 且不使用 `"tools"`：

```json
{
  "servers": {
    "maskrail": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"],
      "env": {
        "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
      }
    }
  }
}
```

### OpenCode（V2 / V1）

请先用 `opencode --version` 核对版本：

- **OpenCode V2** 可使用 CLI 一行添加（全局生效加 `--global`）：

```bash
opencode mcp add maskrail -- npx -y @maskrail/mcp

# 或带目录白名单
opencode mcp add maskrail \
  --env MASKRAIL_ALLOWED_ROOTS=/path/to/your/workspace \
  -- npx -y @maskrail/mcp

opencode mcp list
```

手动编辑 `opencode.jsonc` / `opencode.json` 时，**OpenCode V2** 要求将服务放在 `mcp.servers` 下：

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "maskrail": {
        "type": "local",
        "command": ["npx", "-y", "@maskrail/mcp"],
        "environment": {
          "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
        }
      }
    }
  }
}
```

- **OpenCode V1**（`1.x`）：`opencode mcp add` 会写入全局配置且不支持 `--global`，建议直接手动编辑对应作用域的 `opencode.jsonc` / `opencode.json`，将 `maskrail` 直接放在 `mcp` 下：

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "maskrail": {
      "type": "local",
      "command": ["npx", "-y", "@maskrail/mcp"],
      "environment": {
        "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
      }
    }
  }
}
```

### Windsurf / Cline / Roo Code / Gemini CLI / Claude Desktop（通用 `mcpServers` JSON）

以下客户端均支持与 Cursor 相同的 `mcpServers` JSON 结构，按对应路径写入即可：

| 客户端 | 配置文件路径 |
| --- | --- |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |
| Cline | 扩展设置中的 `cline_mcp_settings.json` |
| Roo Code | 全局 `mcp_settings.json` 或项目根目录 `.roo/mcp.json` |
| Gemini CLI | `~/.gemini/settings.json` 或项目 `.gemini/settings.json` |
| Claude Desktop | `~/Library/Application Support/Claude/claude_desktop_config.json`（macOS）或 `%APPDATA%\Claude\claude_desktop_config.json`（Windows） |

> **桌面 GUI 客户端 PATH 提醒**：Cursor、Windsurf、Claude Desktop 等桌面应用启动本地 stdio 子进程时，不会加载你的交互式 shell 配置（如 `.zshrc` 中由 `nvm` / `fnm` / `volta` 注入的 `PATH`）。若提示找不到 `npx`，请将 `command` 替换为本机 `npx` 的绝对路径，或确保 Node.js 20+ 位于 GUI 进程继承的 `PATH` 中。

> `MASKRAIL_ALLOWED_ROOTS` 为可选项，支持按当前系统路径分隔符（macOS / Linux 用 `:`，Windows 用 `;`）配置一个或多个允许访问的根目录，并会解析真实路径防止符号链接越界。若提交到团队共享的 `.mcp.json`，请省略本机绝对路径。

在开源仓库内本地开发调试时，也可以直接启动：

```bash
pnpm mcp
```

## 暴露的工具

全部工具均严格基于**本地路径**或规则元数据工作，不提供任何接收或返回原始文本的工具：

| 工具名 | 只读标记 | 说明 |
| --- | --- | --- |
| `scan_file` | `readOnlyHint: true` | 扫描单个本地 UTF-8 文本文件（支持可选 `rulePackIds`、`locale`、`regions`、`configPath`、`maxBytes`、`minRisk`），仅返回文件路径、命中数量、风险级别、规则与配置摘要 |
| `redact_file` | `readOnlyHint: false` | 单次读取并以原子临时文件写入新的 `outputPath`（支持可选 `overwrite`、`rulePackIds`、`locale`、`regions`、`configPath`、`maxBytes`、`minRisk`），默认拒绝覆盖原文件或已有目标 |
| `scan_directory` | `readOnlyHint: true` | 按路径递归扫描目录中的本地 UTF-8 文本文件（支持可选 `glob`、`rulePackIds`、`locale`、`regions`、`configPath`、`maxBytes`、`minRisk`），跳过符号链接、`.git`、`node_modules`、二进制/非法 UTF-8/超大文件，仅返回聚合与单文件元数据摘要 |
| `redact_directory` | `readOnlyHint: false` | 按路径递归脱敏 `inputDir` 到独立的 `outputDir`（支持可选 `glob`、`overwrite`、`rulePackIds`、`locale`、`regions`、`configPath`、`maxBytes`、`minRisk`），强制排除 `outputDir` 自身且禁止 `outputDir === inputDir` |
| `list_rule_packs` | `readOnlyHint: true` | 列出内置规则包 ID、名称、作用域（`global`/`regional`）、区域、语言、默认状态与规则数 |

## 配置信任边界与目录批处理安全

- **禁止静默信任仓库配置（`allowAutoDiscovery: false`）**：MCP 服务端始终关闭配置文件自动发现，绝不会因为目标目录或工作目录内存在 `maskrail.config.json` / `.maskrailrc.json` 就自动生效豁免或关闭规则。只有调用方显式传入 `configPath`（严格限定 `.json` 且受 `MASKRAIL_ALLOWED_ROOTS` 约束）时才会加载，并在返回结果中始终透明报告 `configPath`、`allowlistedCount`、`disabledPackIds`、`disabledRuleIds` 与 `customRuleCount`。
- **目录批处理防护**：`scan_directory` 与 `redact_directory` 自动跳过所有符号链接（计入 `skippedSymlinks`），强制排除 `.git`、`node_modules` 与 `outputDir` 物理目录，干净跳过二进制（NUL 检测）、损坏 UTF-8 及超过 `maxBytes`（默认 `10 MiB`、硬顶 `50 MiB`）的文件，且对多级新建输出目录先校验存在祖先路径再创建。

## 隐私与协议说明

- **仅返回元数据，不返回原始敏感命中值**：所有工具接收本地文件或目录路径而非原始文本，返回体仅包含输入/输出路径、计数、规则摘要与配置透明度字段（注意文件路径本身若含用户名或内部项目名仍可能具有一定敏感性；脱敏后的输出文件在对外分享前仍建议人工复核）。
- **协议兼容性**：采用标准换行分隔 JSON-RPC 2.0 over stdio（stdout 零日志噪音），支持 `initialize`（兼容 `2024-11-05`、`2025-03-26`、`2025-06-18`、`2025-11-25` 协议版本协商）、`tools/list`、`tools/call` 与 `ping`。
- **规范错误处理**：路径越界、文件不存在、目标文件已存在、二进制或非法配置等工具级校验错误会返回标准 MCP `{ isError: true, content: [...] }`，便于模型安全识别并修正调用，而不会导致服务端异常退出。
- **推荐搭配 Skill**：配合 [Agent Skill（`maskrail-local-redaction`）](./agent-skill.md) 与 [Agent 自动安装配置指南](./agent-setup.md) 使用，可引导助手先调用本地脱敏再分析问题。
