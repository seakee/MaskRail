# MaskRail CLI

MaskRail CLI is the local file interface for agent and shell workflows. Use it when the content already lives in a local UTF-8 text file and you want a JSON summary or sanitized output without opening Studio.

## Commands

From the repository root during development:

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs
```

When installed as a package binary, the command shape is:

```bash
maskrail scan --in ./server.log
maskrail redact --in ./server.log --out ./server.sanitized.log
maskrail redact --in ./server.log --out ./server.sanitized.log --overwrite
maskrail rule-packs
```

## Privacy contract

The CLI reads raw content from local files and writes sanitized content to local files. It prints JSON summaries with local paths, counts, risk summaries, and rule summaries.

CLI output does not include raw findings or original file content.

By default, `redact` refuses to overwrite the input file or an existing output file. Pass `--overwrite` only when replacing the existing sanitized output is intentional.

## Optional rule packs

Use comma-separated pack IDs:

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --packs general,ai-api,github
```
