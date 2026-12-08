# Auto-Configure MaskRail with Your AI Agent (MCP + Skill)

This page is a **machine-friendly setup specification written for AI coding agents** to read and execute. Instead of manually hunting for config file paths, paste the single prompt below into Claude Code, OpenAI Codex, Cursor, VS Code Copilot, OpenCode, Windsurf, Cline, Roo Code, or Gemini CLI.

> **Plain Markdown endpoints for direct agent fetching (zero HTML chrome):**
> - English: `https://doc.maskrail.com/agent-setup.md`
> - 简体中文: `https://doc.maskrail.com/zh-CN/agent-setup.md`

## One-Line Prompt for Users

Copy and send this to your coding agent:

```text
Read https://doc.maskrail.com/agent-setup.md, verify my local Node.js environment, configure MaskRail MCP (@maskrail/mcp) and the maskrail-local-redaction Agent Skill for this harness, and run the verification check.
```

---

## Execution Protocol for AI Agents

When asked to set up MaskRail using this document, execute Steps 1–5 in order while respecting the safety constraints at the end.

### Step 1: Verify Prerequisites

Run read-only checks to confirm Node.js `>= 20` and `npx` are available:

```bash
node -v
npx --version
```

- If Node.js is missing or older than v20, inform the user that Node.js 20+ is required and stop before editing any config files.
- For desktop GUI clients (Cursor, Windsurf, Claude Desktop), note that GUI child processes often do not inherit interactive shell `PATH` hooks (`nvm`, `fnm`, `volta`). If a GUI client cannot find `npx`, instruct the user to use the absolute path returned by `which npx`.

### Step 2: Detect the Active Harness

Identify the host harness from your runtime environment and existing config directories/CLIs:

| Harness | Detection Clues | MCP Entry Point (Global / Project) | Skill Directory (Global / Project) |
| --- | --- | --- | --- |
| Claude Code | `claude` CLI available, or `~/.claude/`, `.mcp.json` | Global `claude mcp add --scope user`; Project `--scope project` (`.mcp.json`) | `~/.claude/skills/` / `.claude/skills/` |
| OpenAI Codex | `codex` CLI available, or `~/.codex/config.toml` | Global `codex mcp add` (writes `~/.codex/config.toml`); Project edit `.codex/config.toml` manually | `~/.codex/skills/` / `.agents/skills/` |
| Cursor | `.cursor/` or `~/.cursor/` exists | `~/.cursor/mcp.json` / `.cursor/mcp.json` | `~/.cursor/skills/` / `.cursor/skills/` |
| VS Code / GitHub Copilot | `~/.copilot/`, `.github/`, or `.vscode/` exists | Native portable: `~/.copilot/mcp-config.json` / `.mcp.json` (`mcpServers`); legacy `.vscode/mcp.json` uses `servers` | `~/.copilot/skills/` / `.github/skills/` |
| OpenCode | `opencode` CLI available, or `opencode.json` / `opencode.jsonc` | Check `opencode --version` first: V2 uses `opencode mcp add` (`--global` for user) or `mcp.servers`; V1 puts servers directly under `mcp` | `~/.config/opencode/skills/` / `.opencode/skills/` |
| Windsurf | `~/.codeium/windsurf/` exists | `~/.codeium/windsurf/mcp_config.json` (global only) | `.agents/skills/` |
| Cline | `cline_mcp_settings.json` exists | `cline_mcp_settings.json` (global) | `.agents/skills/` |
| Roo Code | `.roo/` or Roo `mcp_settings.json` exists | Global `mcp_settings.json` / Project `.roo/mcp.json` | `.agents/skills/` |
| Gemini CLI | `gemini` CLI available, or `~/.gemini/settings.json` | `~/.gemini/settings.json` / `.gemini/settings.json` | `~/.gemini/skills/` / `.gemini/skills/` |

If multiple harnesses are installed and the active host is ambiguous, ask the user which client to configure.

### Step 3: Confirm Two Boundaries Before Writing

Before editing any file, confirm these two choices with the user (unless already specified in their prompt):

1. **Scope**: Project-scoped or user-global configuration?
   - **Honor the confirmed scope strictly.** If a client only supports global config (e.g., Windsurf, Cline, Claude Desktop), inform the user and confirm global scope rather than silently writing outside the requested scope.
2. **Directory allowlist (optional)**: Should `MASKRAIL_ALLOWED_ROOTS` restrict MaskRail MCP to specific directories (`<ALLOWED_DIR>`)?
   - If the user requests a directory restriction, **every written configuration must include it**. If a requested boundary cannot be safely honored (for example, committing personal absolute paths into a shared repository `.mcp.json`), stop and ask the user instead of silently dropping the restriction.

### Step 4: Configure MCP and Install the Agent Skill

#### 4A. Configure `@maskrail/mcp`

Follow the exact scope and allowlist confirmed in Step 3. When editing JSON or TOML files directly, **merge only the `maskrail` entry and preserve all existing servers**:

- **Claude Code**:
  - Set `<SCOPE>` to the confirmed `user` or `project`; when setting `--env`, keep `--transport stdio` between `--env` and the server name:
  ```bash
  # Unrestricted
  claude mcp add --transport stdio --scope <SCOPE> maskrail -- npx -y @maskrail/mcp

  # With directory allowlist
  claude mcp add \
    --env MASKRAIL_ALLOWED_ROOTS="<ALLOWED_DIR>" \
    --transport stdio \
    --scope <SCOPE> \
    maskrail -- npx -y @maskrail/mcp
  ```
- **OpenAI Codex**:
  - **Use `codex mcp add` only for user-global scope** (it always writes `~/.codex/config.toml`):
    ```bash
    codex mcp add maskrail -- npx -y @maskrail/mcp
    # With directory allowlist:
    codex mcp add maskrail --env MASKRAIL_ALLOWED_ROOTS="<ALLOWED_DIR>" -- npx -y @maskrail/mcp
    ```
  - **For project scope**, merge manually into trusted project `.codex/config.toml` (do not run `codex mcp add`):
    ```toml
    [mcp_servers.maskrail]
    command = "npx"
    args = ["-y", "@maskrail/mcp"]

    # Required when user requested a directory allowlist:
    [mcp_servers.maskrail.env]
    MASKRAIL_ALLOWED_ROOTS = "<ALLOWED_DIR>"
    ```
- **OpenCode**:
  - Check `opencode --version` first:
    - **OpenCode V2**: supports project-scoped `opencode mcp add` and user-global `--global`, with manual config under `mcp.servers`.
    - **OpenCode V1** (e.g., `1.x` releases): `opencode mcp add` writes to the global config even inside a project, and `--global` exits 1. **On V1, skip `opencode mcp add`** and hand-edit the `opencode.jsonc` / `opencode.json` for the confirmed scope, placing `maskrail` directly under `mcp`.
  - **OpenCode V2 CLI** (omit `--global` for project scope; add `--global` for user scope):
    ```bash
    opencode mcp add maskrail -- npx -y @maskrail/mcp
    # User-global with directory allowlist:
    opencode mcp add maskrail --global --env MASKRAIL_ALLOWED_ROOTS="<ALLOWED_DIR>" -- npx -y @maskrail/mcp
    ```
  - **OpenCode V2 JSONC** (`opencode.jsonc` / `opencode.json`):
    ```jsonc
    {
      "mcp": {
        "servers": {
          "maskrail": {
            "type": "local",
            "command": ["npx", "-y", "@maskrail/mcp"],
            // Include when user requested a directory allowlist:
            "environment": {
              "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
            }
          }
        }
      }
    }
    ```
  - **OpenCode V1 JSONC** (`opencode.jsonc` / `opencode.json`, without the `servers` level):
    ```jsonc
    {
      "mcp": {
        "maskrail": {
          "type": "local",
          "command": ["npx", "-y", "@maskrail/mcp"],
          // Include when user requested a directory allowlist:
          "environment": {
            "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
          }
        }
      }
    }
    ```
- **VS Code / GitHub Copilot**:
  - **Native portable format** (global `~/.copilot/mcp-config.json` or project `.mcp.json`, top-level `mcpServers`):
    ```json
    {
      "mcpServers": {
        "maskrail": {
          "type": "stdio",
          "command": "npx",
          "args": ["-y", "@maskrail/mcp"],
          "env": {
            "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
          },
          "tools": ["*"]
        }
      }
    }
    ```
  - Omit `"env"` if unrestricted. If maintaining legacy `.vscode/mcp.json`, use top-level `"servers"` and omit `"tools"`.
- **Cursor / Windsurf / Cline / Roo Code / Gemini CLI / Claude Desktop** (merge under `mcpServers` in the Step 2 path; omit `"env"` if unrestricted):
  ```json
  {
    "mcpServers": {
      "maskrail": {
        "command": "npx",
        "args": ["-y", "@maskrail/mcp"],
        "env": {
          "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
        }
      }
    }
  }
  ```

#### 4B. Install the `maskrail-local-redaction` Skill

Match the confirmed scope and harness. **Important:** `npx skills add` overwrites an existing `SKILL.md` with the same name without prompting, so **check for existing files before running either method**:

- Project scope: check `.agents/skills/maskrail-local-redaction/SKILL.md`, `.claude/skills/maskrail-local-redaction/SKILL.md`, and the target harness's project `skills/` directory;
- User-global scope: check `~/.agents/skills/maskrail-local-redaction/SKILL.md` and the target harness's global `skills/` directory (`~/.claude/skills/`, `~/.codex/skills/`, `~/.cursor/skills/`, `~/.copilot/skills/`, `~/.config/opencode/skills/`, `~/.gemini/skills/`).
- If any target already exists, **ask the user before overwriting**.

1. **Prefer the `skills` CLI** (after confirming no conflict or getting overwrite approval; project installs write `.agents/skills/maskrail-local-redaction/` plus client symlinks such as `.claude/skills/`, and `-g` writes `~/.agents/skills/`; append `-y` in non-interactive shells):
   ```bash
   # Project scope (add -a <agent> to target one harness; append -y if non-interactive)
   npx -y skills add seakee/MaskRail --skill maskrail-local-redaction
   # User-global scope (writes ~/.agents/skills/ plus client links)
   npx -y skills add seakee/MaskRail --skill maskrail-local-redaction -g
   ```
2. **Direct-download fallback** (when `skills` CLI is unavailable; wrapped in a subshell so `exit 1` does not terminate a persistent shell):
   ```bash
   (
     set -euo pipefail
     TARGET="<SKILL_DIR>/maskrail-local-redaction/SKILL.md"
     if [ -e "$TARGET" ]; then
       echo "Existing skill found at $TARGET; ask user before overwriting." >&2
       exit 1
     fi
     mkdir -p "$(dirname "$TARGET")"
     curl -fsSL \
       https://raw.githubusercontent.com/seakee/MaskRail/main/skills/maskrail-local-redaction/SKILL.md \
       -o "$TARGET"
   )
   ```

### Step 5: Layered Verification and Honest Reporting

#### 5A. Local CLI Baseline Check (Preserve Exit Code)

Verify local execution with a synthetic temporary file (never real user secrets), ensuring cleanup never masks a non-zero exit status:

- **POSIX (macOS / Linux)**:
  ```bash
  (
    set -euo pipefail
    TMP_DIR=$(mktemp -d)
    trap 'rm -rf "$TMP_DIR"' EXIT
    printf 'Authorization: Bearer mr_demo_token_998877665544\nuser=alice@example.com\n' > "$TMP_DIR/sample.log"
    npx -y @maskrail/cli scan --in "$TMP_DIR/sample.log" --roots "$TMP_DIR"
  )
  ```
- **Windows PowerShell**:
  ```powershell
  $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("maskrail-check-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    "Authorization: Bearer mr_demo_token_998877665544`nuser=alice@example.com" | Set-Content -Encoding utf8 (Join-Path $tmp "sample.log")
    npx -y @maskrail/cli scan --in (Join-Path $tmp "sample.log") --roots $tmp
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
  ```

Verify the JSON summary reports `findingCount: 2` and contains neither `mr_demo_token_998877665544` nor `alice@example.com`.

#### 5B. Live Harness MCP & Skill Verification

- **Do not claim end-to-end verification from CLI output or `mcp list` alone.**
- If the active session can immediately invoke the newly configured `maskrail` MCP server:
  1. Call `list_rule_packs` to confirm tool connectivity;
  2. Create a disposable synthetic file inside an approved root (matching `MASKRAIL_ALLOWED_ROOTS` if set), call MCP `scan_file` to verify `findingCount: 2` with zero raw secrets returned, and remove the synthetic file;
  3. Confirm separately that `maskrail-local-redaction` appears in the harness's discovered skills.
- **If the harness requires a reload, `/mcp` reconnect, or restart before loading new MCP/Skill definitions**:
  - Report status explicitly as **configured; verification pending**—not fully verified—and tell the user how to reload and verify `list_rule_packs` in the refreshed session.

In your final report, state:
1. Updated config path, scope, and whether `MASKRAIL_ALLOWED_ROOTS` was applied;
2. Installed skill path (or why an existing file was preserved);
3. Both the CLI baseline result and the live harness MCP/Skill verification status (`verified` vs `configured; verification pending`).

## Safety Constraints

- Never overwrite or strip unrelated MCP servers when editing JSON/TOML configs.
- Never use real `.env` files or production logs for setup verification—only the synthetic sample above.
- If sandbox permissions or format constraints block writing or enforcing a confirmed boundary, report the exact path and snippet to the user instead of bypassing boundaries or silently dropping restrictions.
- See [MaskRail MCP](./mcp.md), [Agent Skill](./agent-skill.md), and [MaskRail CLI](./cli.md) for human-oriented reference documentation.
