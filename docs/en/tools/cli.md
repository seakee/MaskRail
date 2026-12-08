# MaskRail CLI

MaskRail CLI (`@maskrail/cli`) is a local-first command-line tool for terminal pipes, CI gates, desktop clipboard shortcuts, and AI coding workflows. Use it to scan or redact local UTF-8 files, directories, or standard input without opening a browser.

## Quick Start (Node.js >= 20)

Run directly with `npx` without cloning the repository:

```bash
# Scan a single file (prints counts and rule summary only; never raw values)
npx -y @maskrail/cli scan --in ./server.log

# Redact atomically into a new local file (validates and creates nested output dirs)
npx -y @maskrail/cli redact --in ./server.log --out ./sanitized/server.log

# Explicitly allow replacing an existing sanitized output
npx -y @maskrail/cli redact --in ./server.log --out ./sanitized/server.log --overwrite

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

## Standard Input Pipes (`--stdin`) & Clipboard One-Liners

`--stdin` reads bounded input into memory once to preserve multiline private-key detection and consistent placeholder numbering:

- `redact --stdin` writes **only raw redacted text** to `stdout`; pass `--stats-stderr` to emit the JSON metadata summary to `stderr`.
- If input exceeds `--max-bytes`, contains a binary NUL byte, or is invalid UTF-8, the command fails closed (exit code `1`) with zero bytes written to `stdout` and no raw secret snippets on `stderr`.

```bash
# Redact piped input while writing summary JSON to stderr
cat ./server.log | maskrail redact --stdin --stats-stderr > ./server.sanitized.log

# Scan piped input (prints JSON summary to stdout)
git diff | maskrail scan --stdin --fail-on-findings
```

### Clipboard Sanitization Recipes (macOS / Linux)

Bind a one-liner to macOS Shortcuts, Raycast, or a desktop hotkey to sanitize clipboard text in place:

```bash
# macOS (works in Terminal, macOS Shortcuts "Run Shell Script", or a Raycast Script Command)
pbpaste | maskrail redact --stdin | pbcopy

# Linux Wayland (wl-clipboard)
wl-paste | maskrail redact --stdin | wl-copy

# Linux X11 (xclip)
xclip -o -selection clipboard | maskrail redact --stdin | xclip -i -selection clipboard
```

> **macOS Shortcuts / Raycast PATH note:** GUI launchers often do not load `.zshrc` `PATH` hooks. Use the full binary path (for example `/opt/homebrew/bin/maskrail`) inside Shortcuts or Raycast scripts.

## CI & Pre-commit Gate (`--fail-on-findings`)

`maskrail scan` provides deterministic exit codes for CI pipelines and Git hooks:

| Exit Code | Meaning |
| --- | --- |
| `0` | Clean (no findings at or above `--min-risk`, or `--fail-on-findings` not set) |
| `2` | Findings detected at or above `--min-risk` with `--fail-on-findings` enabled |
| `1` | Any error (invalid options, missing/invalid config, binary/oversized input, boundary violation) |

```bash
# Fail a CI step only when high-risk secrets are found
maskrail scan --dir ./logs --fail-on-findings --min-risk high

# Pre-commit hook example (scan staged diff)
git diff --cached | maskrail scan --stdin --fail-on-findings --min-risk medium
```

## Directory Batch Mode (`--dir` / `--out-dir`)

Scan or redact entire directories recursively:

```bash
# Scan matching .log and .env files recursively
maskrail scan --dir ./logs --glob "**/*.{log,env}"

# Redact into a separate output directory
maskrail redact --dir ./logs --out-dir ./logs-sanitized --glob "**/*.{log,env}" --roots "$PWD"
```

Built-in directory safety invariants:

- Skips all symbolic links (files and directories, counted in `skippedSymlinks`).
- Hard-excludes `.git`, `node_modules`, and the physical `--out-dir` path itself (refuses `--out-dir === --dir`).
- Cleanly skips binary files, invalid UTF-8 files, and oversized files (default `10 MiB`, hard cap `50 MiB`, configurable via `--max-bytes`), reporting `skippedBinary`, `skippedInvalidUtf8`, `skippedOversized`, and `skippedIgnored`.

## Declarative Configuration (`maskrail.config.json`)

By default, the CLI looks for `maskrail.config.json` then `.maskrailrc.json` in `cwd` (bounded by `--roots` when set). Pass `--config <file.json>` to load an explicit config file, or `--no-config` to disable auto-discovery.

Configs are **strictly declarative `.json` only** (`.js`, `.mjs`, `.cjs`, and `.ts` are rejected). Every summary transparently surfaces `configPath`, `allowlistedCount`, `disabledPackIds`, `disabledRuleIds`, and `customRuleCount`:

```json
{
  "locale": "en-US",
  "regions": ["US", "EU"],
  "disabledPackIds": ["nginx"],
  "disabledRuleIds": ["file-path"],
  "allowlist": {
    "hashes": [
      "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ],
    "literals": ["demo_placeholder_value"],
    "ignorePaths": ["fixtures/**", "**/*.bak"]
  },
  "customRules": [
    {
      "id": "acme-internal-token",
      "name": "ACME Internal Token",
      "pattern": "ACME_KEY_[A-Z0-9]{16}",
      "flags": "i",
      "risk": "high",
      "category": "custom",
      "placeholder": "ACME_TOKEN"
    }
  ]
}
```

Configuration safety guards:

- **Hash-first allowlisting**: Prefer `sha256:<64-hex>` hashes so real secrets never appear in config files; `literals` require at least 4 non-whitespace characters.
- **ReDoS & wildcard guard**: Custom rule `pattern` length is capped at 256 characters, flags are limited to `i`, `m`, `u` (`g` is added internally), and nested quantifiers (such as `(a+)+`, `(\w+)*`, `(a|aa)+`), adjacent quantifiers (`++`, `*+`, `+*`), backreferences (`\1`), unbounded lookbehinds, and blanket match-all patterns (`.*`, `.+`, `[\s\S]*`) are rejected.

## Privacy & Safety Contract

- Reads each file once into a single `Buffer`, scans and redacts that exact decoded text in memory, and writes output atomically via a same-directory temp file (`0600`) + `rename` with zero network requests.
- JSON summaries contain paths, counts, risk totals, rule names, and config transparency fields only—**never raw matched secrets or raw file content**.
- Refuses to overwrite the source input file or an existing output file unless `--overwrite` is explicitly supplied.

## Optional Rule Packs, Locale/Region & Directory Boundaries

Select specific comma-separated rule packs (`--packs`), override regional PII defaults with `--locale` or `--region`, and optionally restrict accessible directories with `--roots` or `MASKRAIL_ALLOWED_ROOTS` (realpath-verified against symlink escapes, including multi-level new output directories):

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
