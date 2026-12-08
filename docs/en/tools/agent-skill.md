# Agent Skill (`maskrail-local-redaction`)

`maskrail-local-redaction` is a cross-platform skill following the open Agent Skills specification (`SKILL.md` with YAML frontmatter), located at `skills/maskrail-local-redaction/SKILL.md`.

Its role is to give AI coding agents **redact-first workflow guidance**: instead of asking you to paste raw logs, `.env` configs, tokens, or stack traces into chat, it directs the agent to route local file paths through [MaskRail MCP](./mcp.md) or `npx -y @maskrail/cli` and read only the sanitized copy.

> **Security boundary note:** An Agent Skill provides prompt-level workflow guidance, not a hard OS or sandbox control that physically prevents raw file reads. Pair it with `MASKRAIL_ALLOWED_ROOTS` (`--roots`), host tool approvals, and manual review of sanitized outputs before sharing externally.

## How Skill, MCP, and CLI Work Together

| Setup | Prerequisites | Behavior |
| --- | --- | --- |
| **MCP + Skill (Recommended)** | Node.js ≥ 20 + `@maskrail/mcp` configured + Skill installed | Guides the agent to call MCP `redact_file` / `scan_file` by path rather than reading raw files directly; MCP returns path and count metadata rather than raw matched values, and only `*.sanitized.*` enters context |
| **Skill only (Zero MCP config)** | Node.js ≥ 20 + shell access | Guides the agent to fall back to `npx -y @maskrail/cli` on disk when MCP is unavailable, printing metadata summaries only |
| **MCP only** | Node.js ≥ 20 + `@maskrail/mcp` configured | Local redaction tools are available, though you usually need to explicitly ask the agent to call `maskrail` |

## Installation

### Option 1: Install via `skills` CLI (Recommended)

Specify the skill name explicitly, plus project scope (default) or user-global scope (`-g`) and optional target agent (`-a <agent>`):

```bash
# Project-scoped install
npx skills add seakee/MaskRail --skill maskrail-local-redaction

# User-global install
npx skills add seakee/MaskRail --skill maskrail-local-redaction -g
```

### Option 2: Let your AI coding agent configure both MCP and Skill

Point your agent at the **[Agent Auto-Setup Guide](./agent-setup.md)** (plain Markdown: `https://doc.maskrail.com/agent-setup.md`). It checks Node.js, confirms scope and directory restrictions with you, configures `@maskrail/mcp`, installs the skill, and verifies the setup.

### Option 3: Manual copy per harness

Copy `skills/maskrail-local-redaction/SKILL.md` from the repository into your harness's skills directory:

| Harness / Client | User-Global Path | Project-Scoped Path |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/maskrail-local-redaction/SKILL.md` | `.claude/skills/maskrail-local-redaction/SKILL.md` |
| OpenAI Codex | `~/.codex/skills/maskrail-local-redaction/SKILL.md` | `.agents/skills/maskrail-local-redaction/SKILL.md` |
| Cursor | `~/.cursor/skills/maskrail-local-redaction/SKILL.md` | `.cursor/skills/maskrail-local-redaction/SKILL.md` |
| VS Code / GitHub Copilot | `~/.copilot/skills/maskrail-local-redaction/SKILL.md` | `.github/skills/maskrail-local-redaction/SKILL.md` or `.agents/skills/maskrail-local-redaction/SKILL.md` |
| OpenCode | `~/.config/opencode/skills/maskrail-local-redaction/SKILL.md` | `.opencode/skills/maskrail-local-redaction/SKILL.md` or `.agents/skills/maskrail-local-redaction/SKILL.md` |
| Gemini CLI | `~/.gemini/skills/maskrail-local-redaction/SKILL.md` | `.gemini/skills/maskrail-local-redaction/SKILL.md` |
| Other Agent Skills clients | Client's global `skills/` folder | `.agents/skills/maskrail-local-redaction/SKILL.md` |

## Workflow Guidance Covered by the Skill

1. **Keep raw files out of model context**: Directs the agent to pass local file paths to MCP `redact_file` / `scan_file` or `npx -y @maskrail/cli` rather than running `cat` or file-read tools on unredacted secret files.
2. **Inspect sanitized output only**: After redaction completes, instructs the agent to inspect only `*.sanitized.*` and report finding counts, risk levels, and output paths (remember that paths themselves can be sensitive, and sanitized outputs still need review before external sharing).
3. **Respect input files and directory boundaries**: Never overwrites original inputs in place. If `MASKRAIL_ALLOWED_ROOTS` blocks a path, instructs the agent to stop and explain the boundary instead of reading the raw file directly.
4. **Route screenshots & PDFs to local browser tools**: Directs you to redact sensitive images or PDFs locally in the browser ([Image Redactor](./image-redactor.md) / [PDF Redactor](./pdf-redactor.md) or [www.maskrail.com](https://www.maskrail.com)) and visually inspect them before sharing.

## Example Prompts

- "Redact `./logs/prod-error.log` locally first, then help me diagnose the stack trace."
- "Sanitize `.env.local` into `.env.sanitized` so I can review it before drafting a GitHub issue."
- "Scan `./incident.log` for leaked secrets without printing any raw values."
