---
name: maskrail-local-redaction
description: Use whenever handling sensitive logs, stack traces, .env configs, request dumps, screenshots, or PDFs that must be redacted before sharing with an AI model, issue tracker, or teammate. Routes raw files through local MaskRail MCP or CLI file-path tools instead of pasting raw secrets into chat.
---

# MaskRail Local Redaction

Keep raw secrets, credentials, tokens, emails, IPs, and private local paths out of model context and public threads.

## Hard Privacy Rules

- Never ask the user to paste raw logs, `.env` files, cookies, tokens, or stack traces into chat.
- Never read a raw sensitive file directly into model context before redacting it.
- Prefer local file-path redaction tools (`redact_file` / `scan_file` via `@maskrail/mcp`, or `npx -y @maskrail/cli`) so raw values stay strictly on disk.
- Only inspect the sanitized output file (`*.sanitized.*`) after redaction completes.
- CLI JSON summaries and MCP tool outputs are safe to share with the user because they report file paths, counts, risk totals, and rule names—never raw matched values.

## Text Files (Logs, `.env`, JSON, YAML, Request Dumps)

### 1. Prefer MaskRail MCP when available

If the `maskrail` MCP server is connected (`@maskrail/mcp`):

1. Ask for or locate the local input file path (do not open or print its raw contents).
2. Choose a sibling output path such as `<name>.sanitized.log` (never overwrite the original file).
3. Call `redact_file` with `{ "inputPath": "<input>", "outputPath": "<output>" }` (optionally pass `rulePackIds` from `list_rule_packs` or `overwrite: true` only when replacing an existing sanitized output is intentional).
4. Report the finding counts, rule breakdown, and sanitized output path to the user.
5. Read only `<output>` if further debugging or issue drafting is needed.

If `redact_file` or `scan_file` returns `isError: true` with `outside MASKRAIL_ALLOWED_ROOTS`, inform the user which directory boundary blocked access instead of reading the raw file directly.

### 2. Fallback to MaskRail CLI (Zero-Install via `npx`)

When MCP is not configured, run the local CLI via shell without printing raw file contents:

```bash
# Scan only (summary JSON, no raw values)
npx -y @maskrail/cli scan --in ./server.log

# Redact to a separate local file
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log

# Optional: restrict allowed roots or choose specific rule packs
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log --packs general,ai-api,github --roots "$PWD"
```

If `maskrail` is installed globally (`npm i -g @maskrail/cli`), invoke `maskrail` directly in place of `npx -y @maskrail/cli`.

## Screenshots & PDF Documents

CLI and MCP operate on UTF-8 text files only. When the user wants to share a screenshot or PDF containing secrets:

- Do not ask the user to upload or attach the unredacted image or PDF into chat.
- Direct the user to redact it locally in their browser first (zero uploads):
  - **Images / Screenshots** (smooth blur, mosaic, solid blackout, strips EXIF/GPS): `https://www.maskrail.com/image/` (or self-hosted MaskRail Studio `/image-redactor`)
  - **PDF Documents** (page-by-page visual redaction + clean raster PDF rebuild that strips selectable text layers and metadata): `https://www.maskrail.com/pdf/` (or self-hosted MaskRail Studio `/pdf-redactor`)
- Remind the user to visually inspect every redacted image or PDF page before sharing.

## What Never To Do

- Do not say: *"Paste the raw `.env` or error log here and I will redact it for you."*
- Do not run `cat`, `head`, `tail`, or file-read tools on unredacted secret files when a local MaskRail redaction step has been requested.
- Do not overwrite the original input file in place.
