# MaskRail MCP

MaskRail MCP (`@maskrail/mcp`) is a local stdio Model Context Protocol server that lets AI coding assistants (Claude Code, Cursor, Codex, Windsurf, and others) scan or redact local UTF-8 files **by path**, keeping raw logs and secrets out of chat context.

## Quick Setup (One-Line `npx`, Node.js >= 20)

Add MaskRail to your MCP client configuration:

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

> `MASKRAIL_ALLOWED_ROOTS` is optional. Supply one or more allowed directories separated by the platform path delimiter (`:` on macOS/Linux, `;` on Windows). Real paths are resolved to block symlink escapes.

From the repository root during local development:

```bash
pnpm mcp
```

## Exposed Tools

| Tool | Read-Only Hint | Description |
| --- | --- | --- |
| `scan_file` | `readOnlyHint: true` | Scans a local UTF-8 file and returns finding counts, risk totals, and rule summary only |
| `redact_file` | `readOnlyHint: false` | Writes sanitized output to `outputPath` and returns metadata; refuses to overwrite the input or an existing output unless `overwrite: true` is passed |
| `list_rule_packs` | `readOnlyHint: true` | Lists built-in rule packs, default-enabled status, and rule counts |

## Privacy & Protocol Details

- **Zero raw secret leakage**: Tools take local file paths rather than raw text and never return original matched values or source lines.
- **Protocol negotiation**: Newline-delimited JSON-RPC 2.0 over stdio supporting `initialize` (negotiating `2024-11-05`, `2025-03-26`, `2025-06-18`, and `2025-11-25`), `tools/list`, `tools/call`, and `ping`.
- **Standard MCP tool errors**: Boundary violations, missing files, and overwrite refusals return `{ isError: true, content: [...] }` so agents can recover cleanly instead of treating them as server crashes.
- **Pair with Agent Skill**: Combine with [Agent Skill (`maskrail-local-redaction`)](./agent-skill.md) to enforce local-first redaction before troubleshooting.
