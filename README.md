# MaskRail

[简体中文](README.zh-CN.md)

MaskRail is a local-first text, image, and PDF redaction workspace for developers who need to share logs, config snippets, request dumps, troubleshooting screenshots, and documents without leaking secrets.

Everything runs on your machine. Studio works in the browser, while CLI and MCP tools read local files and write local sanitized outputs. There is no account, no upload flow, and no hosted processing service.

> Before you post, sanitize.

## What You Can Do

- Clean logs, stack traces, `.env` files, request dumps, JSON, YAML, Docker Compose snippets, and support bundles.
- Manually redact screenshots locally with solid black boxes, mosaic, or blur, stripping EXIF metadata on export.
- Manually redact PDF pages locally with solid black boxes and rebuild a clean raster PDF without the source text layer or metadata.
- Test rule packs before adding new detections or changing existing ones.
- Run local text file redaction from a shell, CI job, or local automation.

Built-in rules cover common developer leak patterns such as API keys, bearer tokens, JWTs, cookies, authorization headers, GitHub tokens, AI provider keys, cloud credentials, Stripe keys, payment card candidates, webhook URLs, database URLs, Redis URLs, emails, IPs, local paths, private keys, and China-specific identifiers.

See the [capability map](docs/en/product/capabilities.md) and [rule coverage](docs/en/development/rule-coverage.md) for the detailed view.

## Documentation

Full bilingual documentation is live at **[doc.maskrail.com](https://doc.maskrail.com)** (built directly from `docs/` via `apps/docs`), and the browser Studio also includes an in-app `/docs` view:

- [Online Docs — English](https://doc.maskrail.com/en/) ([Markdown source](docs/en/))
- [在线文档 — 简体中文](https://doc.maskrail.com/zh-CN/) ([Markdown 源文件](docs/zh-CN/))

Key guides:

- [Self-hosting](docs/en/deployment/self-hosting.md)
- [GitHub Pages deployment](docs/en/deployment/github-pages.md)
- [Image Redactor](docs/en/tools/image-redactor.md)
- [PDF Redactor](docs/en/tools/pdf-redactor.md)
- [CLI](docs/en/tools/cli.md)
- [MCP](docs/en/tools/mcp.md)
- [Rule authoring](docs/en/development/rule-authoring.md)
- [Privacy model](docs/en/product/privacy-model.md)

## Project Layout

MaskRail is a monorepo with the following surfaces:

- `apps/studio`: the browser workspace for log sanitizing, manual image redaction, visual PDF redaction, and rule testing.
- `apps/docs`: the standalone static bilingual documentation site (`doc.maskrail.com`).
- `packages/cli` and `packages/mcp`: local file-path tools for shell, CI, and local automation.

Shared packages:

- `packages/core`: the text scan and redact engine.
- `packages/rules`: built-in rule packs.
- `packages/image-redactor-core`: the zero-dependency pixel and canvas image redaction engine.
- `packages/pdf-redactor-core`: normalized page coordinates, page-isolated redaction, and clean raster PDF rebuilding engine.
- `packages/local-files`: the local file adapter shared by CLI and MCP.

See [project structure](docs/en/development/project-structure.md) for package boundaries and dependency flow.

## Privacy Model

MaskRail is designed around a simple rule: raw content should stay in the browser runtime or in local files.

- Studio processes text, image, and PDF inputs strictly in the browser.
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

The source code is open source and self-hostable.

Self-hosted public versions must use their own branding and must not imply that they are the official hosted version. See [Trademark](TRADEMARK.md).

## Contributing

Useful contributions include new rules, false-positive reports, false-negative reports, UI improvements, documentation, and real-world examples with sensitive values already removed.

See [Contributing](CONTRIBUTING.md) and [rule authoring](docs/en/development/rule-authoring.md).

## Security

Do not report security issues in public issues. See [Security](SECURITY.md).

MaskRail helps reduce accidental leaks, but it cannot guarantee perfect detection. Always review exported content before publishing.

## Roadmap

- Better rule tuning and examples.
- More developer-specific rule packs.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
