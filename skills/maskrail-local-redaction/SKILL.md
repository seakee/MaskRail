---
name: maskrail-local-redaction
description: Use whenever handling sensitive logs, stack traces, .env configs, request dumps, screenshots, or PDFs that must be redacted before sharing with an AI model, issue tracker, or teammate. Routes raw files through local MaskRail MCP file-path tools (or user-run local redaction) instead of pasting raw secrets into chat.
---

# MaskRail Local Redaction

Keep raw secrets, credentials, tokens, emails, IPs, and private local paths out of model context and public threads.

## Hard Privacy Rules

- Never ask the user to paste raw logs, `.env` files, cookies, tokens, or stack traces into chat.
- Never read a raw sensitive file directly into model context before redacting it.
- Prefer local file-path MCP tools (`scan_file`, `redact_file`, `scan_directory`, `redact_directory`, `list_rule_packs` via `@maskrail/mcp`) so raw values stay strictly on disk and never enter model context.
- Only inspect the sanitized output file (`*.sanitized.*`) after redaction completes.
- MCP tool results and local CLI summary JSON are safe to share because they report file paths, counts, risk totals, and rule IDs—never raw matched values.
- Never run remote package downloaders or ad-hoc network execution commands on the user's behalf when MCP is unavailable.

## Text Files (Logs, `.env`, JSON, YAML, Request Dumps)

### 1. Use the Connected MaskRail MCP Server (Preferred)

When the `maskrail` MCP server (`@maskrail/mcp`) is connected:

1. Ask for or locate the local input file or directory path (do not open or print raw contents).
2. Optionally call `list_rule_packs` to confirm exact `rulePackIds` or region codes, or call `scan_file` / `scan_directory` first for a read-only risk preview.
3. Choose a separate sibling output path such as `<name>.sanitized.log` (never overwrite the original file).
4. Call `redact_file` with `{ "inputPath": "<input>", "outputPath": "<output>" }` (or `redact_directory` for trees; pass `overwrite: true` only when replacing an existing sanitized output is intentional).
5. Report finding counts, risk totals, matched rule IDs, and the sanitized output path to the user.
6. Read only `<output>` if further debugging or issue drafting is needed.

If a tool returns `isError: true` because a path is outside `MASKRAIL_ALLOWED_ROOTS`, inform the user which directory boundary blocked access instead of reading the raw file directly.

### 2. When MaskRail MCP Is Not Connected (User-Run Local Redaction)

Do **not** download or execute remote packages automatically and do **not** read raw sensitive files into chat. Instead, ask the user to redact locally first using one of two zero-upload options they control:

- **Local Web Studio (Zero Upload)**: Ask the user to redact the text in their own browser at `https://www.maskrail.com` (or their self-hosted MaskRail Studio instance) and paste only the redacted output.
- **Pre-installed Local CLI**: If the user has already reviewed and installed `@maskrail/cli` locally (`maskrail` binary on `PATH`), suggest they run it themselves and share only the resulting sanitized file:
  - Scan only: `maskrail scan --in ./server.log`
  - Redact to sibling file: `maskrail redact --in ./server.log --out ./server.sanitized.log`
  - Restrict roots / rule packs: `maskrail redact --in ./server.log --out ./server.sanitized.log --packs general,ai-api,github --roots "$PWD"`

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
