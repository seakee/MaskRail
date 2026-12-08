# Capabilities

MaskRail provides local-first redaction for developer logs, config snippets, request dumps, troubleshooting screenshots, local PDFs, and local text files. This page explains what each tool does and what output it creates.

## At a Glance

| Need | Use | What You Get |
| --- | --- | --- |
| Clean text before sharing | Log Sanitizer, CLI, MCP, Rule Tester | Redacted text, masked previews, and summary counts |
| Mask screenshots before sharing | Image Redactor (browser-local) | Redacted PNG/WebP/JPEG with black box, mosaic, or blur and stripped EXIF |
| Mask sensitive PDF pages before sharing | PDF Redactor (browser-local) | Clean raster-rebuilt PDF with zero source text layer or metadata |
| Review or extend detection rules | Rule Tester and rule docs | Rule pack results, examples, and redacted previews |
| Use MaskRail from automation | CLI and MCP | Local file-path workflows with safe summaries |
| Keep assistants away from raw content | MCP tools | A workflow based on paths and sanitized outputs |

## Text Redaction

Text redaction is shared across Studio, CLI, MCP, and Rule Tester.

- `packages/core` scans text, resolves overlapping matches, creates stable placeholders, and applies enabled redactions.
- `packages/rules` provides the built-in rule packs and rule-specific replacement behavior.

The default rules cover common leak patterns in developer workflows: API keys, bearer tokens, JWTs, cookies, authorization headers, private keys, GitHub tokens, AI provider keys, cloud credentials, Stripe keys, webhook URLs, database URLs, Redis URLs, emails, IPs, paths, account IDs, domains, timestamps, versions, payment card candidates, and China-specific identifiers.

Repeated values get the same placeholder, so a redacted log remains readable without preserving the secret. When rules overlap, MaskRail favors higher-risk and more specific matches.

## Public npm Core Packages

`@maskrail/core`, `@maskrail/rules`, `@maskrail/image-redactor-core`, and `@maskrail/pdf-redactor-core` are open-source packages (`AGPL-3.0-only`) designed for public npm distribution and integration into internal tooling, log pipelines, or browser apps:

```bash
pnpm add @maskrail/core @maskrail/rules @maskrail/image-redactor-core @maskrail/pdf-redactor-core
```

`@maskrail/core`, `@maskrail/rules`, and `@maskrail/image-redactor-core` ship with zero runtime dependencies; `@maskrail/pdf-redactor-core` depends only on pure-JS `pdf-lib` and `@maskrail/image-redactor-core`, all with full TypeScript declarations.

## Browser Tools

### Log Sanitizer

Use Log Sanitizer for pasted logs, stack traces, configs, request dumps, and support snippets. You can also import local UTF-8 text files up to 5 MiB. You can choose rule packs, review findings, turn individual findings on or off, preview the redacted result, and export text or Markdown.

Raw text stays in the browser tab. Exported files are generated locally through browser download APIs.

### Image Redactor

Use Image Redactor to load local PNG, JPEG, or WebP screenshots (or paste with `Ctrl/Cmd+V`), draw manual redaction boxes using solid black fill, mosaic, or 3-pass box blur with undo/redo, and re-encode a clean metadata-free image from `<canvas>` (stripping EXIF, GPS, and embedded thumbnails). See [Image Redactor](../tools/image-redactor.md) for security details.

### PDF Redactor

Use PDF Redactor to open unencrypted local PDFs (up to `30 MiB` / `40 pages`), draw manual solid black boxes per page, and rebuild a clean raster PDF that removes the original selectable text layer, annotations, attachments, and metadata. See [PDF Redactor](../tools/pdf-redactor.md) for security boundaries.

### Rule Tester

Use Rule Tester to understand or tune detection behavior. It shows rule packs, examples, findings, and redacted previews without leaving the browser.

## Local Automation

### CLI

Use the CLI when redaction should happen from a shell, a local script, or CI:

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs
```

The CLI reads local UTF-8 files, writes sanitized outputs, and prints JSON summaries. It refuses to overwrite the input file and only replaces existing output files when overwrite is explicit.

### MCP

Use MCP when an assistant should work with local files without seeing raw content. The server exposes:

- `scan_file`
- `redact_file`
- `list_rule_packs`

Responses include paths, counts, and summaries, not raw matched values. Set `MASKRAIL_ALLOWED_ROOTS` when you want to restrict which directories the server may access.

## Current Limits

- Text detection is rule-based and can miss secrets.
- Both Image Redactor and PDF Redactor perform manual visual masking only — no OCR, automatic detection, or batch queues. Review every exported image or page manually and prefer solid black boxes for high-risk credentials.
- Exported PDFs contain raster page images only with no selectable text layer; browser-local limits are `30 MiB` / `40 pages` and unencrypted PDFs only.
- The browser text tool accepts UTF-8 text files only; use the CLI for larger files.
- CLI and MCP currently target UTF-8 text files, not binary bundles.
- Broad personal data such as names and addresses is intentionally conservative to avoid high false positives.

## Scope Boundaries

The current open-source release covers local text/config redaction, manual image redaction, and manual visual PDF redaction (page-by-page raster rebuild). Large-file batch queues, automatic OCR, and team audit workflows are outside the open-source MVP.

## Related Docs

- [Project structure](../development/project-structure.md)
- [Rule coverage](../development/rule-coverage.md)
- [Rule authoring](../development/rule-authoring.md)
- [Image Redactor](../tools/image-redactor.md)
- [PDF Redactor](../tools/pdf-redactor.md)
- [CLI](../tools/cli.md)
- [MCP](../tools/mcp.md)
- [Privacy model](./privacy-model.md)
