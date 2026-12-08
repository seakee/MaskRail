# MaskRail CLI

MaskRail CLI (`@maskrail/cli`) is a local-first command-line tool for terminal scripts, CI jobs, and AI coding workflows. Use it when content already lives in a local UTF-8 text file and you want a JSON summary or sanitized copy without opening a browser.

## Quick Start (Node.js >= 20)

Run directly with `npx` without cloning the repository:

```bash
# Scan for secrets (prints counts and rule summary only; never raw values)
npx -y @maskrail/cli scan --in ./server.log

# Redact into a new local file
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log

# Explicitly allow replacing an existing sanitized output
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log --overwrite

# List built-in rule packs
npx -y @maskrail/cli rule-packs
```

Or install globally to invoke `maskrail` directly:

```bash
npm install -g @maskrail/cli
maskrail --version
maskrail redact --in ./server.log --out ./server.sanitized.log
```

From the repository root during local development:

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- rule-packs
```

## Privacy & Safety Contract

- Reads raw files locally and writes sanitized copies locally with zero network requests.
- Prints JSON summaries containing paths, counts, risk totals, and rule names only—**never raw matched secrets or raw file content**.
- Refuses to overwrite the source input file or an existing output file unless `--overwrite` is explicitly supplied.

## Optional Rule Packs, Locale/Region & Directory Boundaries

Select specific comma-separated rule packs (`--packs`), override regional PII defaults with `--locale` or `--region`, and optionally restrict accessible directories with `--roots` or `MASKRAIL_ALLOWED_ROOTS` (realpath-verified against symlink escapes):

```bash
npx -y @maskrail/cli redact \
  --in ./server.log \
  --out ./server.sanitized.log \
  --locale en-US \
  --roots "$PWD"

# Activate multiple regional PII packs alongside all global packs
npx -y @maskrail/cli scan --in ./audit.log --region CN,US,EU

# Or pick explicit packs (always overrides --locale / --region)
npx -y @maskrail/cli redact \
  --in ./server.log \
  --out ./server.sanitized.log \
  --packs general,ai-api,github \
  --roots "$PWD"
```
For automated coding-agent workflows, see [MaskRail MCP](./mcp.md) and [Agent Skill](./agent-skill.md).
