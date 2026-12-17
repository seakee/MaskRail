# @maskrail/mcp
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-seakee-maskrail-b28569f2/badge.svg)](https://www.tensorblock.co/mcp/servers/github-seakee-maskrail-b28569f2)


Local-first stdio Model Context Protocol (MCP) server for scanning and redacting local UTF-8 files by path—so raw logs, configs, and secrets never enter AI model context.

## Quick Setup

Add MaskRail to your MCP client configuration (Claude Code, Cursor, Codex, Windsurf, etc.):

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

> `MASKRAIL_ALLOWED_ROOTS` is optional and accepts platform path-delimited roots (`:` on macOS/Linux, `;` on Windows) to restrict file access to approved directories.

## Exposed Tools

| Tool | Read-Only | Description |
| --- | --- | --- |
| `scan_file` | Yes | Scan a local UTF-8 file and return finding counts, risk levels, rule summary, and config metadata only |
| `redact_file` | No | Atomically write a sanitized copy to `outputPath` without overwriting the source file (or existing destination unless `overwrite: true`) |
| `scan_directory` | Yes | Recursively scan local UTF-8 files under `inputDir` by path (skips symlinks, `.git`, `node_modules`, binary, invalid UTF-8, and oversized files) |
| `redact_directory` | No | Recursively redact local UTF-8 files from `inputDir` into a separate `outputDir` (hard-excludes `outputDir`, refuses `outputDir === inputDir`) |
| `list_rule_packs` | Yes | List built-in MaskRail rule packs and rule counts |

## Privacy & Protocol

- Runs 100% locally over stdio JSON-RPC (newline-delimited); supports MCP protocol versions `2024-11-05`, `2025-03-26`, `2025-06-18`, and `2025-11-25`.
- Never auto-discovers workspace `maskrail.config.json` files (`allowAutoDiscovery: false`); configs must be explicitly passed via `configPath` within `MASKRAIL_ALLOWED_ROOTS`.
- Never returns raw secret values or raw file content in tool responses.
- Tool-level validation and path-boundary failures return standard MCP `{ isError: true, content: [...] }` responses so agents can recover safely.

## Links

- Online web app (Text, Image & PDF): [www.maskrail.com](https://www.maskrail.com)
- Documentation: [doc.maskrail.com/en/tools/mcp/](https://doc.maskrail.com/en/tools/mcp/)
- Official MCP Registry ID: `io.github.seakee/maskrail` (manifest: [`server.json`](https://github.com/seakee/MaskRail/blob/main/packages/mcp/server.json))
- Agent Skill: [github.com/seakee/MaskRail/tree/main/skills/maskrail-local-redaction](https://github.com/seakee/MaskRail/tree/main/skills/maskrail-local-redaction)

## License

AGPL-3.0-only.
