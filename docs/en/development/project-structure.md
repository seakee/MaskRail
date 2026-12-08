# Project Structure

MaskRail is a pnpm workspace with two static web apps (Studio and Docs) and several local-first packages.

For product behavior and user-facing capability boundaries, see [Capabilities](../product/capabilities.md). This page covers the code layout and dependency flow.

## Workspace layout

- `apps/studio`: Vite React app for browser-local log sanitizing, manual image redaction, visual PDF redaction, and rule testing workflows.
- `apps/docs`: standalone static documentation site builder that reads directly from `docs/` to produce the bilingual docs site (`doc.maskrail.com`).
- `packages/core`: pure TypeScript text scan, risk, mask, and redact engine.
- `packages/rules`: built-in rule packs and rule-specific replacements.
- `packages/image-redactor-core`: zero-dependency pixel and HTML Canvas local image redaction engine (solid black, mosaic, 3-pass box blur, history stack, and EXIF-stripping export).
- `packages/pdf-redactor-core`: normalized page coordinates, file/page validation guards, per-page isolation, and clean raster PDF rebuilding via `pdf-lib`.
- `packages/local-files`: local text-file adapter shared by CLI and MCP.
- `packages/cli`: command-line entrypoint for local file scanning and redaction.
- `packages/mcp`: JSON-RPC MCP-style local file tools for agents.
- `docs`: single source of truth for bilingual Markdown documentation, rendered both on GitHub and by `apps/docs`.
- `scripts`: build helper scripts, such as `generate-service-worker.mjs` for the versioned precache manifest.
- `tests/e2e`: Playwright end-to-end and GitHub Pages base-path regression tests.
- `skills/maskrail-local-redaction`: cross-platform local-first redaction skill (`SKILL.md`) for coding agents.

## Dependency flow

Dependencies should flow in one direction:

```txt
apps/studio -> packages/core, packages/rules, packages/image-redactor-core, packages/pdf-redactor-core
apps/docs -> docs/
packages/rules -> packages/core
packages/pdf-redactor-core -> packages/image-redactor-core
packages/local-files -> packages/core, packages/rules
packages/cli -> packages/local-files
packages/mcp -> packages/local-files
```

`packages/core`, `packages/rules`, `packages/image-redactor-core`, and `packages/pdf-redactor-core` stay browser-safe and Node-independent. `packages/local-files`, `packages/cli`, and `packages/mcp` are the Node-specific boundary.

## Studio organization

- `src/App.tsx`: application shell, navigation state, SEO metadata, and footer.
- `src/routes.tsx`: lazy page imports and route metadata.
- `src/components`: shared UI pieces such as links, headers, notices, and finding lists.
- `src/content`: static page data that is easier to maintain outside render components.
- `src/features`: feature-specific helpers and hooks with focused tests.
- `src/pages`: route-level page components (including `NotFoundPage`).
- `src/i18n`: supported locales and message catalogs.
- `src/utils`: small browser utilities such as clipboard, downloads, and local UTF-8 text file loading.
- `sw.template.js`: service worker template injected at build time with a content hash and static precache manifest.

## Common commands

Run these from the repository root:

```bash
pnpm dev
pnpm lint
pnpm test
pnpm build
pnpm dev:docs
pnpm build:docs
pnpm check
pnpm test:e2e
pnpm test:e2e:base
```

Use `pnpm check` before publishing or opening a pull request.
