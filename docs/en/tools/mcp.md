# MaskRail MCP

MaskRail MCP (`@maskrail/mcp`) is a local stdio Model Context Protocol server that lets AI coding assistants scan or redact local UTF-8 files **by path**, keeping raw logs, `.env` configs, and secrets out of chat context.

> Want your coding agent to detect your harness, configure MCP + Skill, and verify the setup automatically? Hand it the **[Agent Auto-Setup Guide](./agent-setup.md)** (plain Markdown: `https://doc.maskrail.com/agent-setup.md`).

## Supported Harnesses & Setup (Node.js >= 20)

Different AI coding harnesses use different configuration formats and file paths (for example, Codex uses TOML, OpenCode V2 uses `mcp.servers`, and legacy `.vscode/mcp.json` uses `servers`). Pick the snippet for your client:

### Claude Code

Add directly from the CLI (`--env` is variadic, so place another option such as `--transport stdio` between `--env` and the server name):

```bash
# Local project scope
claude mcp add --transport stdio maskrail -- npx -y @maskrail/mcp

# Restrict allowed directories and save to user scope (or use --scope project for .mcp.json)
claude mcp add \
  --env MASKRAIL_ALLOWED_ROOTS=/path/to/your/workspace \
  --transport stdio \
  --scope user \
  maskrail -- npx -y @maskrail/mcp

# Verify connection (or run /mcp inside Claude Code)
claude mcp list
```

For shared team repos, you can also place the standard `mcpServers` JSON block below in `.mcp.json` at the repository root.

### OpenAI Codex (CLI / Desktop / IDE)

Codex CLI, Desktop, and the IDE extension share `config.toml` (`~/.codex/config.toml` globally, or `.codex/config.toml` inside trusted projects). Note that `codex mcp add` always writes to user-global `~/.codex/config.toml`; edit `.codex/config.toml` directly for project-scoped setup:

```bash
# Add to user-global ~/.codex/config.toml
codex mcp add maskrail -- npx -y @maskrail/mcp

# Or restrict accessible directories
codex mcp add maskrail \
  --env MASKRAIL_ALLOWED_ROOTS=/path/to/your/workspace \
  -- npx -y @maskrail/mcp

# Inspect configured servers (or run /mcp in the TUI)
codex mcp list
```

When editing global `~/.codex/config.toml` or project `.codex/config.toml` manually, use TOML table syntax:

```toml
[mcp_servers.maskrail]
command = "npx"
args = ["-y", "@maskrail/mcp"]

[mcp_servers.maskrail.env]
MASKRAIL_ALLOWED_ROOTS = "/path/to/your/workspace"
```

### Cursor

Add to project `.cursor/mcp.json` or global `~/.cursor/mcp.json`:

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

**Native portable Copilot format (recommended):** workspace-root `.mcp.json` or global `~/.copilot/mcp-config.json` (top-level `mcpServers`):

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

**Legacy editor-managed format (`.vscode/mcp.json`):** uses top-level `"servers"` and omits `"tools"`:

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

### OpenCode (V2 / V1)

Check `opencode --version` first:

- **OpenCode V2** supports one-line CLI setup (append `--global` for user-wide setup):

```bash
opencode mcp add maskrail -- npx -y @maskrail/mcp

# Or with directory boundary
opencode mcp add maskrail \
  --env MASKRAIL_ALLOWED_ROOTS=/path/to/your/workspace \
  -- npx -y @maskrail/mcp

opencode mcp list
```

When editing `opencode.jsonc` / `opencode.json` manually, **OpenCode V2** places servers under `mcp.servers`:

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

- **OpenCode V1** (`1.x`): `opencode mcp add` writes to the global config and rejects `--global`. Hand-edit the `opencode.jsonc` / `opencode.json` for your desired scope and place `maskrail` directly under `mcp`:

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

### Windsurf / Cline / Roo Code / Gemini CLI / Claude Desktop (Standard `mcpServers` JSON)

These clients accept the same `mcpServers` JSON structure shown under Cursor:

| Client | Configuration Path |
| --- | --- |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |
| Cline | `cline_mcp_settings.json` in extension settings |
| Roo Code | Global `mcp_settings.json` or project-root `.roo/mcp.json` |
| Gemini CLI | `~/.gemini/settings.json` or project `.gemini/settings.json` |
| Claude Desktop | `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows) |

> **Desktop GUI PATH note:** Desktop clients (Cursor, Windsurf, Claude Desktop) often do not inherit interactive shell `PATH` hooks (such as `nvm`, `fnm`, or `volta`). If a GUI client reports that `npx` cannot be found, set `"command"` to the full path of `npx` or ensure Node.js 20+ is on the GUI runtime `PATH`.

> `MASKRAIL_ALLOWED_ROOTS` is optional. Supply one or more allowed directories separated by the platform path delimiter (`:` on macOS/Linux, `;` on Windows). Real paths are resolved to block symlink escapes. Avoid committing personal absolute paths into shared repository `.mcp.json` files.

From the repository root during local development:

```bash
pnpm mcp
```

## Exposed Tools

Every tool operates strictly on **local paths** or built-in rule metadata—there are zero raw-text input or output tools:

| Tool | Read-Only Hint | Description |
| --- | --- | --- |
| `scan_file` | `readOnlyHint: true` | Scans a local UTF-8 file (supports optional `rulePackIds`, `locale`, `regions`, `configPath`, `maxBytes`, `minRisk`) and returns file path, finding counts, risk totals, rule summary, and config transparency metadata only |
| `redact_file` | `readOnlyHint: false` | Reads once and atomically writes sanitized output to `outputPath` (supports optional `overwrite`, `rulePackIds`, `locale`, `regions`, `configPath`, `maxBytes`, `minRisk`); refuses to overwrite the input or an existing output unless `overwrite: true` |
| `scan_directory` | `readOnlyHint: true` | Recursively scans local UTF-8 files under `inputDir` by path (supports optional `glob`, `rulePackIds`, `locale`, `regions`, `configPath`, `maxBytes`, `minRisk`); skips symlinks, `.git`, `node_modules`, binary, invalid UTF-8, and oversized files |
| `redact_directory` | `readOnlyHint: false` | Recursively redacts local UTF-8 files from `inputDir` into a separate `outputDir` (supports optional `glob`, `overwrite`, `rulePackIds`, `locale`, `regions`, `configPath`, `maxBytes`, `minRisk`); hard-excludes `outputDir` itself and refuses `outputDir === inputDir` |
| `list_rule_packs` | `readOnlyHint: true` | Lists built-in rule packs, `scope` (`global`/`regional`), `regions`, `locales`, default-enabled status, and rule counts |

## Config Trust Boundary & Directory Safety

- **No silent workspace config trust (`allowAutoDiscovery: false`)**: The MCP server always disables automatic config discovery so an untrusted repository's `maskrail.config.json` or `.maskrailrc.json` can never silently suppress findings or disable rule packs. Config files are loaded only when explicitly passed via `configPath` (strictly `.json` and bounded by `MASKRAIL_ALLOWED_ROOTS`), and every summary transparently reports `configPath`, `allowlistedCount`, `disabledPackIds`, `disabledRuleIds`, and `customRuleCount`.
- **Directory batch safeguards**: `scan_directory` and `redact_directory` skip all symbolic links (`skippedSymlinks`), hard-exclude `.git`, `node_modules`, and physical `outputDir`, skip binary (NUL probe), invalid UTF-8, and oversized files (default `10 MiB`, hard cap `50 MiB`), and validate existing ancestors before creating multi-level output directories.

## Privacy & Protocol Details

- **Metadata only, never raw matched values**: Tools take local file or directory paths rather than raw text and return only paths, counts, rule summaries, and config transparency fields. Note that file paths themselves can reveal usernames or project names, and sanitized outputs should still be reviewed before external sharing.
- **Protocol negotiation**: Newline-delimited JSON-RPC 2.0 over stdio (with zero stdout noise) supporting `initialize` (negotiating `2024-11-05`, `2025-03-26`, `2025-06-18`, and `2025-11-25`), `tools/list`, `tools/call`, and `ping`.
- **Standard MCP tool errors**: Boundary violations, missing files, overwrite refusals, binary inputs, and invalid configs return `{ isError: true, content: [...] }` so agents can recover cleanly instead of treating them as server crashes.
- **Pair with Agent Skill**: Combine with [Agent Skill (`maskrail-local-redaction`)](./agent-skill.md) and the [Agent Auto-Setup Guide](./agent-setup.md) to guide agents toward local-first redaction before troubleshooting.
