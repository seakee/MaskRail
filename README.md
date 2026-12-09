# MaskRail

[简体中文](README.zh-CN.md) · [**Try Online (maskrail.com)**](https://www.maskrail.com) · [Image Redactor](https://www.maskrail.com/image/) · [PDF Redactor](https://www.maskrail.com/pdf/) · [Docs](https://doc.maskrail.com/en/) · [Open-Source Demo](https://seakee.github.io/MaskRail/)

[![Release](https://img.shields.io/github/v/release/seakee/MaskRail)](https://github.com/seakee/MaskRail/releases)
[![CI](https://github.com/seakee/MaskRail/actions/workflows/ci.yml/badge.svg)](https://github.com/seakee/MaskRail/actions/workflows/ci.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)

**MaskRail** is a local-first **text, image, and PDF redaction toolkit** for developers who need to sanitize logs, `.env` configs, stack traces, troubleshooting screenshots, and documents before sharing them with AI tools, teammates, or issue trackers.

Everything runs on your device—in your browser or local terminal. No account, no upload flow, and no server-side document processing.

> Before you post, sanitize.

## 5-Second Example

Before:

```text
Authorization: Bearer mr_demo_token_998877665544
DATABASE_URL=postgres://app:DemoPass99@10.24.8.15:5432/orders
2026-12-08 ERROR Request from 203.0.113.42 (alice@example.com) failed at /Users/alice/app/server.ts:48
```

After local MaskRail redaction:

```text
Authorization: [REDACTED_AUTHORIZATION_1]
DATABASE_URL=[REDACTED_DATABASE_URL_1]
2026-12-08 ERROR Request from 203.0.x.x (a***@example.com) failed at /Users/[USER]/app/server.ts:48
```

## Use Online vs Self-Host / Embed

| Use Case | Recommended Entry | Details |
| --- | --- | --- |
| **Ready-to-use browser app** | **[www.maskrail.com](https://www.maskrail.com)** ([Text](https://www.maskrail.com) · [Image](https://www.maskrail.com/image/) · [PDF](https://www.maskrail.com/pdf/)) | Free official local web app powered by these open-source core packages. Zero uploads, with instant text redaction, feathered blur/mosaic, PDF thumbnail rail, zoom, and fullscreen review |
| **Verify open-source reference / self-host** | **[Open-Source Demo](https://seakee.github.io/MaskRail/)** / `apps/studio` | Minimal reference Studio UI from this repository for GitHub Pages, static hosting, or internal deployment |
| **Full bilingual documentation** | **[doc.maskrail.com](https://doc.maskrail.com/en/)** | Standalone technical and privacy docs built directly from `docs/` |
| **Embed in code / CLI / AI agents** | **npm packages** below, `packages/cli`, `packages/mcp` | Reuse the scanning, image pixel redaction, and PDF rebuild engines in your own apps, scripts, CI, or MCP workflows |

## What You Can Do

- **Text & log redaction**: Clean logs, stack traces, `.env` files, W3C HAR 1.2 captures, request dumps, JSON, YAML, Docker Compose snippets, and support bundles. Ships with 20 built-in rule packs (116 high-precision rules) across 13 global secret/security packs (AI providers, GitHub/GitLab/npm/PyPI/PlanetScale/Neon/Grafana/Postman/SaaS, AWS/Azure/GCP/Alibaba/Tencent/Supabase/Vercel/Vault/Doppler, Stripe, webhooks, DB/Redis, K8s, Nginx, `.env`, HAR 1.2/Web) and 7 locale-adapted regional PII packs (`china`, `pii-us`, `pii-eu-uk`, `pii-jp`, `pii-kr`, `pii-tw`, `pii-latam`) with mathematical checksum validation.
- **Local image redaction**: Manually redact screenshots locally with solid black boxes, mosaic, or blur, rebuilding pixels and stripping EXIF, GPS, and embedded thumbnails on export.
- **Local PDF redaction & rebuild**: Visually redact PDF pages locally and rebuild a brand-new raster PDF from scratch—stripping the original selectable text layer, embedded fonts, annotations, form fields, and Info metadata.
- **Rule testing & local automation**: Validate custom rules in the rule tester, or run local file-path redaction via CLI and MCP (returning only paths, counts, and summaries—never raw secrets).

See the [capability map](docs/en/product/capabilities.md) and [rule coverage](docs/en/development/rule-coverage.md) for the detailed view.

## npm Packages & Quick Integration

Core packages are published to npm under `AGPL-3.0-only` for direct use in browser or Node.js projects:

| Package | Description | npm |
| --- | --- | --- |
| `@maskrail/core` | Text scanning, overlap resolution, and placeholder redaction engine | [![npm](https://img.shields.io/npm/v/@maskrail/core)](https://www.npmjs.com/package/@maskrail/core) |
| `@maskrail/rules` | 20 built-in rule packs (116 rules) covering global developer secrets, HAR 1.2 captures, and locale-adapted checksummed PII | [![npm](https://img.shields.io/npm/v/@maskrail/rules)](https://www.npmjs.com/package/@maskrail/rules) |
| `@maskrail/image-redactor-core` | Zero-dependency pixel and canvas image redaction engine | [![npm](https://img.shields.io/npm/v/@maskrail/image-redactor-core)](https://www.npmjs.com/package/@maskrail/image-redactor-core) |
| `@maskrail/pdf-redactor-core` | Normalized PDF page geometry, page-isolated redaction, and clean raster PDF rebuild engine | [![npm](https://img.shields.io/npm/v/@maskrail/pdf-redactor-core)](https://www.npmjs.com/package/@maskrail/pdf-redactor-core) |
| `@maskrail/local-files` | Local UTF-8 file adapter and `MASKRAIL_ALLOWED_ROOTS` boundary guard | [![npm](https://img.shields.io/npm/v/@maskrail/local-files)](https://www.npmjs.com/package/@maskrail/local-files) |
| `@maskrail/cli` | Zero-install `npx` CLI for local log & config redaction | [![npm](https://img.shields.io/npm/v/@maskrail/cli)](https://www.npmjs.com/package/@maskrail/cli) |
| `@maskrail/mcp` | Local stdio MCP server for file-path redaction without leaking raw secrets into chat | [![npm](https://img.shields.io/npm/v/@maskrail/mcp)](https://www.npmjs.com/package/@maskrail/mcp) |

One-line CLI, MCP & Agent Skill (Node.js >= 20):

```bash
# Local file redaction from terminal (never prints raw secrets)
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log

# Install cross-platform Agent Skill (Claude Code / Codex / Cursor)
npx skills add seakee/MaskRail
```

MCP client config (`mcp.json` — see [MCP harness guide](docs/en/tools/mcp.md) for Claude Code, Codex TOML, VS Code, and OpenCode, or hand [`doc.maskrail.com/agent-setup.md`](https://doc.maskrail.com/agent-setup.md) to your agent to auto-configure):

```json
{
  "mcpServers": {
    "maskrail": {
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"]
    }
  }
}
```

TypeScript / JavaScript SDK quick start:

```bash
pnpm add @maskrail/core @maskrail/rules
```

```ts
import { redactText, scanText } from '@maskrail/core'
import { getRulesFromPacks } from '@maskrail/rules'

const raw = 'Authorization: Bearer mr_demo_token_998877665544'
const findings = scanText(raw, getRulesFromPacks())
const { output } = redactText(raw, findings)
// => Authorization: [REDACTED_AUTHORIZATION_1]
```

## Documentation

Full bilingual documentation is live at **[doc.maskrail.com](https://doc.maskrail.com)** (built directly from `docs/` via `apps/docs`), and the browser Studio also includes an in-app `/docs` view:

- [Online Docs — English](https://doc.maskrail.com/en/) ([Markdown source](docs/en/))
- [在线文档 — 简体中文](https://doc.maskrail.com/zh-CN/) ([Markdown 源文件](docs/zh-CN/))

Key guides:

- [Self-hosting](docs/en/deployment/self-hosting.md) · [GitHub Pages deployment](docs/en/deployment/github-pages.md)
- [Image Redactor](docs/en/tools/image-redactor.md) · [PDF Redactor](docs/en/tools/pdf-redactor.md)
- [CLI](docs/en/tools/cli.md) · [MCP](docs/en/tools/mcp.md) · [Agent Skill](docs/en/tools/agent-skill.md) · [Agent Auto-Setup](docs/en/tools/agent-setup.md)
- [Rule authoring](docs/en/development/rule-authoring.md) · [Privacy model](docs/en/product/privacy-model.md)

## Project Layout

MaskRail is a monorepo with the following surfaces:

- `apps/studio`: open-source browser workspace for log sanitizing, manual image redaction, visual PDF redaction, and rule testing.
- `apps/docs`: standalone static bilingual documentation site (`doc.maskrail.com`).
- `packages/cli` and `packages/mcp`: local file-path tools for shell, CI, and AI agent workflows (`@maskrail/cli`, `@maskrail/mcp`).
- `skills/maskrail-local-redaction`: cross-platform local-first redaction skill (`SKILL.md`) for coding agents.

Shared packages:

- `packages/core`: text scan and redact engine (`@maskrail/core`).
- `packages/rules`: built-in rule packs (`@maskrail/rules`).
- `packages/image-redactor-core`: zero-dependency pixel and canvas image redaction engine (`@maskrail/image-redactor-core`).
- `packages/pdf-redactor-core`: normalized page coordinates, page-isolated redaction, and clean raster PDF rebuilding engine (`@maskrail/pdf-redactor-core`).
- `packages/local-files`: local file adapter shared by CLI and MCP (`@maskrail/local-files`).
See [project structure](docs/en/development/project-structure.md) for package boundaries and dependency flow.

## Privacy Model

MaskRail is designed around a simple rule: raw content stays in the browser runtime or in local files.

- Studio processes text, image, and PDF inputs locally in the browser (the PDF worker is bundled locally with zero external CDN requests).
- CLI and MCP tools return paths, counts, and summaries instead of raw matches.
- The service worker only caches static app assets from the same origin.
- User content is not written to `localStorage` by MaskRail.

See [Privacy](PRIVACY.md), [Security](SECURITY.md), [privacy model](docs/en/product/privacy-model.md), and [how local processing works](docs/en/product/how-local-processing-works.md).

## Run Locally

```bash
corepack enable
pnpm install
pnpm dev
```

Build and check:

```bash
pnpm check
```

Browser regression tests (run `pnpm exec playwright install chromium` first if needed):

```bash
pnpm test:e2e
pnpm test:e2e:base
```

Run local file redaction:

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
```

Start the local MCP server:

```bash
pnpm mcp
```

## Deploy

Build the static Studio app:

```bash
pnpm build
```

The static output is written to `apps/studio/dist/`.

For a GitHub Pages project site:

```bash
VITE_BASE_PATH=/<repo-name>/ pnpm build
cp apps/studio/dist/index.html apps/studio/dist/404.html
```

The repository includes `.github/workflows/pages.yml` to run this automatically on `main`. See [GitHub Pages deployment](docs/en/deployment/github-pages.md).

## Official vs Self-Hosted

The source code is open source and self-hostable. The official hosted web app runs at **[www.maskrail.com](https://www.maskrail.com)**.

Self-hosted public versions must use their own branding and must not imply that they are the official hosted version. See [Trademark](TRADEMARK.md).

## Contributing

Useful contributions include new rules, false-positive reports, false-negative reports, UI improvements, documentation, and real-world examples with sensitive values already removed.

See [Contributing](CONTRIBUTING.md) and [rule authoring](docs/en/development/rule-authoring.md).

## Security

Do not report security issues in public issues. See [Security](SECURITY.md).

MaskRail helps reduce accidental leaks, but it cannot guarantee perfect detection. Always review exported content before publishing.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
