# GitHub Pages Deployment

GitHub Pages is the default public hosting target for MaskRail Studio. The same static app serves the browser tools and the in-app documentation.

## Repository Settings

1. Open the repository on GitHub.
2. Go to **Settings** -> **Pages**.
3. Set **Build and deployment** source to **GitHub Actions**.
4. Push to `main` or run the `Deploy Pages` workflow manually.

## What the Workflow Does

The repository includes `.github/workflows/pages.yml`.

On each deployment, the workflow:

- installs dependencies with pnpm and installs Playwright Chromium,
- runs `pnpm test:e2e` and `pnpm test:e2e:base` browser regressions,
- sets `VITE_BASE_PATH` to the repository name for project Pages URLs,
- sets `VITE_MASKRAIL_GITHUB_URL` to the current repository,
- runs `pnpm check` (typecheck, Studio unit tests, Docs Gate tests, Studio build with versioned `sw.js` precache manifest, and standalone docs build),
- copies `index.html` to `404.html` for client-side route fallback,
- uploads `apps/studio/dist/` as the Pages artifact,
- deploys the artifact with the official GitHub Pages action.

## Project Site URL

For a project site such as:

```txt
https://<owner>.github.io/<repo-name>/
```

build with:

```bash
VITE_BASE_PATH=/<repo-name>/ pnpm build
```

The workflow uses `${{ github.event.repository.name }}` to set this automatically.

## Custom Domain

For a custom root domain, build with:

```bash
VITE_BASE_PATH=/ pnpm build
```

If the domain is managed by GitHub Pages, add a `CNAME` file to the Pages artifact or configure the custom domain in repository settings.

## Deep Links

MaskRail uses client-side routing. GitHub Pages does not rewrite every route to `index.html`, so the workflow adds a fallback:

```bash
cp apps/studio/dist/index.html apps/studio/dist/404.html
```

This lets paths such as `/docs/github-pages` load the React app when opened directly.

## Local Verification

```bash
pnpm build
test -f apps/studio/dist/index.html
cp apps/studio/dist/index.html apps/studio/dist/404.html
test -f apps/studio/dist/404.html
```

Preview the built site and check:

- `/docs`
- `/docs/github-pages`
- `/how-local-processing-works`
- `/self-hosting`
