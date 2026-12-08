# Agent Skill (`maskrail-local-redaction`)

`maskrail-local-redaction` is a cross-platform skill for AI coding agents (Claude Code, OpenAI Codex, Cursor, and other Agent Skills-compatible clients), located at `skills/maskrail-local-redaction/SKILL.md`.

Its core job is to enforce a local-first privacy discipline: **the agent never asks you to paste raw logs, `.env` configs, tokens, or stack traces into chat**. Instead, it routes local file paths through MaskRail MCP (`@maskrail/mcp`) or `npx -y @maskrail/cli` and inspects only the sanitized output file.

## Installation

### Install via `skills` CLI (Recommended)

```bash
npx skills add seakee/MaskRail
```

### Manual installation

Copy `skills/maskrail-local-redaction/SKILL.md` from this repository into your agent's skills directory:

- **Claude Code**: `~/.claude/skills/maskrail-local-redaction/SKILL.md` (or project-scoped `.claude/skills/maskrail-local-redaction/SKILL.md`)
- **OpenAI Codex**: `~/.codex/skills/maskrail-local-redaction/SKILL.md`
- **Cursor / other Agent Skills clients**: import `skills/maskrail-local-redaction/SKILL.md`

Pair the skill with the local [MaskRail MCP](./mcp.md) server for direct tool calls, or ensure Node.js `>= 20` is available so the skill can fall back to `npx -y @maskrail/cli`.

## Enforced Privacy Rules

1. **Raw files stay out of model context**: The agent passes local file paths to MCP `redact_file` / `scan_file` or `npx -y @maskrail/cli`, rather than reading raw secrets with `cat` or file-read tools.
2. **Sanitized output only**: After redaction succeeds, the agent inspects only the generated `*.sanitized.*` file and reports finding counts, risk levels, and the output path.
3. **Path and overwrite protection**: Original input files are never overwritten in place. If `MASKRAIL_ALLOWED_ROOTS` blocks a path, the agent stops and explains the boundary instead of reading the raw file directly.
4. **Screenshots & PDFs routed to local browser tools**: When sensitive images or PDFs are involved, the skill directs you to local browser redaction ([Image Redactor](./image-redactor.md) / [PDF Redactor](./pdf-redactor.md) or [www.maskrail.com](https://www.maskrail.com)) before sharing.

## Example Prompts

- "Redact `./logs/prod-error.log` locally first, then help me diagnose the stack trace."
- "Sanitize `.env.local` into `.env.sanitized` before we draft a GitHub issue."
- "Scan `./incident.log` for leaked secrets without printing any raw values."
