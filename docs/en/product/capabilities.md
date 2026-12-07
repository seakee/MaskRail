# Capabilities

MaskRail provides local-first text redaction for developer logs, config snippets, request dumps, and support files. This page explains what each tool does and what output it creates.

## At a Glance

| Need | Use | What You Get |
| --- | --- | --- |
| Clean text before sharing | Log Sanitizer, CLI, MCP, Rule Tester | Redacted text, masked previews, and summary counts |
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

`@maskrail/core` and `@maskrail/rules` are published on public npm under `AGPL-3.0-only` for embedding into internal tooling, log pipelines, or browser apps:

```bash
pnpm add @maskrail/core @maskrail/rules
```

Both packages ship with zero runtime dependencies and full TypeScript declarations.

## Browser Tools

### Log Sanitizer

Use Log Sanitizer for pasted logs, stack traces, configs, request dumps, and support snippets. You can also import local UTF-8 text files up to 5 MiB. You can choose rule packs, review findings, turn individual findings on or off, preview the redacted result, and export text or Markdown.

Raw text stays in the browser tab. Exported files are generated locally through browser download APIs.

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

- Detection is rule-based and can miss secrets.
- The browser app accepts UTF-8 text files only; use the CLI for larger files.
- CLI and MCP currently target UTF-8 text files, not binary bundles.
- Broad personal data such as names and addresses is intentionally conservative to avoid high false positives.

## Open-Source Roadmap (Not Yet Released)

The current open-source release focuses strictly on local text and config redaction. The following capabilities are planned for future open-source milestones and are **not yet included in the current release**:

- Local manual image masking MVP (no OCR, no cloud processing)
- Local visual PDF redaction and rasterized page rebuild MVP (no original text layer retained)

## Related Docs

- [Project structure](../development/project-structure.md)
- [Rule coverage](../development/rule-coverage.md)
- [Rule authoring](../development/rule-authoring.md)
- [CLI](../tools/cli.md)
- [MCP](../tools/mcp.md)
- [Privacy model](./privacy-model.md)
