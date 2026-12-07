# Self-Hosting MaskRail

MaskRail ships as a static browser app. Once built, it can be served by GitHub Pages, Cloudflare Pages, Vercel, Netlify, an internal static host, or any simple web server.

## Requirements

- Node.js 22 or newer
- Corepack
- pnpm

## Run Locally

Install dependencies:

```bash
corepack enable
pnpm install
```

Start Studio:

```bash
pnpm dev
```

Open the local Vite URL shown in the terminal.

## Build

```bash
pnpm build
```

The static output is written to `apps/studio/dist/`.

To build the standalone bilingual documentation site (written to `apps/docs/dist/`):

```bash
pnpm build:docs
```

For subpath deployments, set the Vite base path before building:

```bash
VITE_BASE_PATH=/maskrail/ pnpm build
```

To show GitHub links in the app header, set:

```bash
VITE_MASKRAIL_GITHUB_URL=https://github.com/<owner>/<repo> pnpm build
```

## Common Hosts

Cloudflare Pages:

- Build command: `pnpm build`
- Output directory: `apps/studio/dist`

Cloudflare Workers Static Assets (documentation site `apps/docs`):

- Build command: `pnpm build:docs`
- Deploy command: `npx wrangler deploy --config apps/docs/wrangler.jsonc`
- Static assets directory: `apps/docs/dist`

Vercel:

- Framework preset: Vite
- Build command: `pnpm build`
- Output directory: `apps/studio/dist`

Generic static host:

- Build locally or in CI.
- Serve the contents of `apps/studio/dist/`.
- Configure SPA fallback when the host supports it.

## GitHub Pages

MaskRail includes `.github/workflows/pages.yml` for GitHub Pages.

Repository setup:

1. Open **Settings** -> **Pages**.
2. Set **Build and deployment** source to **GitHub Actions**.
3. Push to `main` or run the `Deploy Pages` workflow manually.

For project Pages URLs such as `https://<owner>.github.io/<repo-name>/`, the Vite base path must match the repository path:

```bash
VITE_BASE_PATH=/<repo-name>/ pnpm build
```

The workflow sets this automatically from the repository name. It also copies `index.html` to `404.html` so direct visits to client-side routes like `/docs/github-pages` load the app.

See [GitHub Pages deployment](./github-pages.md) for the full deployment model.

## Verify Local Processing

After deployment, check that user content stays local:

1. Open browser DevTools.
2. Use the Network tab.
3. Run each tool with sample content.
4. Confirm that no request contains logs, text file contents, or generated redaction output.

Static JS, CSS, worker files, and the service worker may load from the same deployment origin.

## Offline Static Cache

Production builds generate a versioned service worker precache manifest containing the main bundle, every published page chunk, and same-origin static assets. After the first online load completes, the app can refresh and open published routes offline.

Do not change it to cache user logs, text file contents, or generated redaction output.

## Docker

This repository does not ship a Docker image yet. If you need one, serve `apps/studio/dist/` with the static web server already used in your environment.
