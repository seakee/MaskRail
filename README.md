<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/readme/logo.svg">
  <img src="assets/readme/logo.svg" alt="MaskRail" width="256">
</picture>

<br />

**Local-first text, image, and PDF redaction for developers, DevOps, and AI workflows.**<br />
Sanitize logs, configs, HAR traces, screenshots, and PDFs locally in memory — zero uploads, zero accounts, one shared 116-rule engine across Web, CLI, MCP, and SDKs.

<br />

[![MaskRail MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/seakee/MaskRail/badges/score.svg)](https://glama.ai/mcp/servers/seakee/MaskRail)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-io.github.seakee%2Fmaskrail-0D9488?style=flat&labelColor=1B2326&logo=modelcontextprotocol&logoColor=2DD4BF)](https://registry.modelcontextprotocol.io/v0.1/servers?search=maskrail)
[![@maskrail/cli](https://img.shields.io/npm/v/@maskrail/cli?style=flat&label=CLI&labelColor=1B2326&color=0F766E&logo=npm&logoColor=CBD5E1)](https://www.npmjs.com/package/@maskrail/cli)
[![@maskrail/mcp](https://img.shields.io/npm/v/@maskrail/mcp?style=flat&label=MCP&labelColor=1B2326&color=0F766E&logo=npm&logoColor=CBD5E1)](https://www.npmjs.com/package/@maskrail/mcp)
[![CI](https://img.shields.io/github/actions/workflow/status/seakee/MaskRail/pages.yml?branch=main&style=flat&label=CI&labelColor=1B2326&logo=githubactions&logoColor=CBD5E1)](https://github.com/seakee/MaskRail/actions/workflows/pages.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-334155?style=flat&labelColor=1B2326)](LICENSE)

<br />

[Live App (9 Languages)](https://www.maskrail.com) &nbsp;·&nbsp; [Documentation](https://doc.maskrail.com/) &nbsp;·&nbsp; [116 Rules](https://www.maskrail.com/rules/) &nbsp;·&nbsp; [Compare](https://www.maskrail.com/compare/) &nbsp;·&nbsp; [30s Privacy Proof](https://www.maskrail.com/trust/) &nbsp;·&nbsp; [简体中文](README.zh-CN.md)

</div>

---

## Preview

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/readme/text-en.png" alt="MaskRail Text Redaction Workbench" width="420" /><br />
      <sub><b>Text Redaction</b> — 20 packs / 116 deterministic rules, instant toggle</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/readme/image-en.png" alt="MaskRail Image Redaction" width="420" /><br />
      <sub><b>Image Redaction</b> — Blur, mosaic, solid black + EXIF/GPS stripped</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/readme/pdf-en.png" alt="MaskRail PDF Redaction" width="420" /><br />
      <sub><b>PDF Redaction</b> — Page-by-page raster rebuild destroys hidden text layers</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/readme/rules-en.png" alt="MaskRail 116 Rules Catalog" width="420" /><br />
      <sub><b>Rule Catalog</b> — Global secrets, W3C HAR 1.2 &amp; 7 regional PII packs</sub>
    </td>
  </tr>
</table>
</div>

---

## Why MaskRail

- **Verifiable zero-upload privacy** — Runs 100% locally in memory (offline PWA supported). Open DevTools Network & Storage tabs and verify zero outbound payload traffic in 30 seconds ([Privacy Proof](https://www.maskrail.com/trust/)).
- **Deterministic 20-pack / 116-rule engine with official checksums** — Detects AI keys, cloud/DB credentials, K8s secrets, W3C HAR 1.2 cookies/headers, sensitive URL query params, and statutory IDs across **7 regions** (US, EU/UK/DE/FR/ES, CN, JP, KR, TW, BR/LATAM including 2026 alphanumeric CNPJ) with mathematical validators (`Mod-11`, `Luhn`, `ISO 13616 MOD-97`, `INSEE Mod-97`, `Mod-23`) — no 500 MB ML model download required.
- **Irreversible image & PDF redaction** — Unlike simple preview/annotation tools that draw a black box over selectable text, MaskRail re-encodes images (stripping EXIF, GPS, and embedded thumbnails) and rebuilds PDFs as clean raster pages (permanently removing underlying text layers and document metadata).
- **Path-only MCP & CLI for coding agents** — `@maskrail/mcp` scans and redacts local UTF-8 files by path and returns only counts, risk summaries, and output paths — raw secrets never enter Claude Code, Codex, or Cursor context.

```txt
Before:
  Authorization: Bearer mr_demo_live_token_998877665544
  DATABASE_URL=postgres://admin:S3cretPass@10.24.0.15:5432/prod
  GET https://api.acme.test/export?api_key=mr_qs_991122334455&page=1
  customer=billing@example.test iban=DE89370400440532013000

After:
  Authorization: [REDACTED_AUTHORIZATION_1]
  DATABASE_URL=[REDACTED_DATABASE_URL_1]
  GET https://api.acme.test/export?[REDACTED_QUERY_1]
  customer=b***@example.test iban=[REDACTED_IBAN_1]
```

---

## Quick Start

### 1. Web App (Zero Install, Offline PWA)

- **Official Web App (9 languages: EN, 简中, 繁中, JA, KO, DE, ES, FR, PT-BR)**: **[www.maskrail.com](https://www.maskrail.com)**
- **Minimal Open-Source Studio (GitHub Pages)**: [seakee.github.io/MaskRail](https://seakee.github.io/MaskRail/)

### 2. CLI (`@maskrail/cli`)

```bash
# Redact a single log, .env, CSV, or 50 MB HAR file locally
npx -y @maskrail/cli redact --in ./incident.log --out ./incident.redacted.log
npx -y @maskrail/cli redact --in ./trace.har --out ./trace.clean.har --max-bytes 52428800

# Redact a directory with regional rules (prints a JSON summary to stdout; never echoes raw secrets)
npx -y @maskrail/cli redact --dir ./logs --out-dir ./logs-redacted --region EU

# CI / pre-commit leak check (exits non-zero on findings)
npx -y @maskrail/cli scan --dir ./artifacts --min-risk medium --fail-on-findings
```

### 3. MCP Server (`@maskrail/mcp`)

Official MCP Registry ID: **`io.github.seakee/maskrail`** · Glama: **[glama.ai/mcp/servers/seakee/MaskRail](https://glama.ai/mcp/servers/seakee/MaskRail)**

```json
{
  "mcpServers": {
    "maskrail": {
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"],
      "env": {
        "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
      }
    }
  }
}
```

Exposes 5 path-only tools: `scan_file`, `redact_file`, `scan_directory`, `redact_directory`, and `list_rule_packs`. See [`packages/mcp/README.md`](packages/mcp/README.md).

### 4. Agent Skill & TypeScript SDK

```bash
# Install the local-redaction skill for Claude Code, Codex, Cursor, etc.
npx skills add seakee/MaskRail
```

```ts
import { redactText, scanText } from '@maskrail/core'
import { getRulesForLocale } from '@maskrail/rules'

const rawText = 'Authorization: Bearer mr_demo_token_1234567890'
const rules = getRulesForLocale('en')
const findings = scanText(rawText, rules)
const { output } = redactText(rawText, findings)
```

---

## Built-in Coverage & Packages

- **13 Global Security Packs (93 rules)**: `general` (headers, JWT, PEM/SSH, URL sensitive query, emails, IPs, paths), `ai-api`, `ai-tools`, `github`, `dev-saas`, `cloud`, `payments`, `docker`, `kubernetes`, `nginx`, `env`, `web` (incl. W3C HAR 1.2 pairs & cookies), `webhook`.
- **7 Regional PII Packs (23 rules, auto-selected by locale or `--region`)**: `china` (ID card, mobile, passport, USCC), `pii-us`, `pii-eu-uk` (`IBAN`, `UK NINO`, `EU VAT`, `DE Steuer-ID`, `FR NIR`, `ES DNI/NIE`), `pii-jp` (`My Number` MIC Mod-11, `Corporate Number` NTA Mod-9), `pii-kr`, `pii-tw`, `pii-latam` (`BR CPF`, `BR CNPJ` incl. 2026 alphanumeric).
- Browse the full searchable matrix at **[www.maskrail.com/rules/](https://www.maskrail.com/rules/)** or see honest trade-offs vs Microsoft Presidio, Gitleaks/TruffleHog, and Adobe Acrobat Pro at **[www.maskrail.com/compare/](https://www.maskrail.com/compare/)**.

| Package | Role | npm |
| --- | --- | --- |
| `@maskrail/core` | Zero-dependency scanning, overlap resolution & placeholder redaction engine | [`@maskrail/core`](https://www.npmjs.com/package/@maskrail/core) |
| `@maskrail/rules` | 20 packs / 116 deterministic rules + regional statutory checksum validators | [`@maskrail/rules`](https://www.npmjs.com/package/@maskrail/rules) |
| `@maskrail/local-files` | Safe local UTF-8 file & directory traversal with root allowlists and size caps | [`@maskrail/local-files`](https://www.npmjs.com/package/@maskrail/local-files) |
| `@maskrail/cli` | Local file, directory & stdin redaction CLI for terminal and CI pipelines | [`@maskrail/cli`](https://www.npmjs.com/package/@maskrail/cli) |
| `@maskrail/mcp` | Path-only stdio MCP server (`io.github.seakee/maskrail`) for coding agents | [`@maskrail/mcp`](https://www.npmjs.com/package/@maskrail/mcp) |
| `@maskrail/image-redactor-core` | Pure-TS pixel-level image redaction (blur, mosaic, blackout, EXIF strip) | [`@maskrail/image-redactor-core`](https://www.npmjs.com/package/@maskrail/image-redactor-core) |
| `@maskrail/pdf-redactor-core` | Pure-TS PDF coordinate mapping & rasterized text-layer-stripping rebuild | [`@maskrail/pdf-redactor-core`](https://www.npmjs.com/package/@maskrail/pdf-redactor-core) |

---

<details>
<summary><b>Development, Self-Hosting &amp; Repository Structure</b></summary>

Requirements: **Node.js `>= 20`** and **`pnpm`** (pinned `11.5.2`).

```bash
pnpm install
pnpm dev              # Start local open-source Studio
pnpm check            # Typecheck + Vitest + Docs Gate + Studio & Docs builds
pnpm test:e2e         # Playwright E2E suite (Studio)
```

Self-host the minimal Studio under a subpath (e.g. GitHub Pages):

```bash
VITE_BASE_PATH=/MaskRail/ pnpm build
cp apps/studio/dist/index.html apps/studio/dist/404.html
```

Run the MCP server via Docker (multi-stage non-root `node:24-alpine` image):

```bash
docker build -t maskrail-mcp .
docker run --rm -i --network=none --read-only \
  -v /path/to/workspace:/workspace \
  -e MASKRAIL_ALLOWED_ROOTS=/workspace \
  maskrail-mcp
```

- `packages/` — 7 publishable npm packages (`core`, `rules`, `local-files`, `cli`, `mcp`, `image-redactor-core`, `pdf-redactor-core`)
- `apps/studio/` — Minimal open-source browser workbench
- `apps/docs/` + `docs/` — Bilingual documentation source powering [doc.maskrail.com](https://doc.maskrail.com/)
- `skills/maskrail-local-redaction/` — Reusable Agent Skill

</details>

---

## More Projects by Seakee

Building local-first developer infrastructure and AI workflow tools:

<table>
  <tr>
    <td width="204" align="center" valign="middle">
      <a href="https://github.com/cpamp-hq/cpamp">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/cpamp-hq/cpamp/main/logo-white.svg">
          <img src="https://raw.githubusercontent.com/cpamp-hq/cpamp/main/logo.svg" alt="CPAMP" width="164">
        </picture>
      </a>
    </td>
    <td valign="middle">
      <p><strong><a href="https://github.com/cpamp-hq/cpamp">CPAMP</a></strong> · <code>MIT</code> · <a href="https://github.com/cpamp-hq/cpamp">GitHub</a> · <a href="https://cpamp.seakee.dev/">Website</a> · <a href="https://cpamp-docs.seakee.dev/">Docs</a></p>
      <p>Self-hosted management &amp; observability dashboard for CLIProxyAPI (CPA) — live request monitoring, usage &amp; cost analytics, quota orchestration, and credential automation. Pair <strong>CPAMP</strong> with <strong>MaskRail</strong> to locally redact logs, configs, and screenshots before sharing issues or prompting AI.</p>
    </td>
  </tr>
</table>

---

## Security, Privacy & License

- **Security, Privacy & Contributing**: Never paste unredacted production secrets into public issues. See [PRIVACY.md](PRIVACY.md), [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md), and [TRADEMARK.md](TRADEMARK.md).
- **License**: [GNU Affero General Public License v3.0 (AGPL-3.0-only)](LICENSE). For commercial licensing inquiries, contact `seakee@maskrail.com`.
