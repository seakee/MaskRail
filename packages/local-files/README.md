# @maskrail/local-files

Local UTF-8 file scanning, redaction, and symlink-safe directory boundary checks (`MASKRAIL_ALLOWED_ROOTS`) shared by [`@maskrail/cli`](https://www.npmjs.com/package/@maskrail/cli) and [`@maskrail/mcp`](https://www.npmjs.com/package/@maskrail/mcp).

## Features

- Single-read UTF-8 `Buffer` pipeline with size caps (10 MiB default / 50 MiB hard cap), NUL binary probe, and fatal UTF-8 validation.
- Enforces realpath-resolved `MASKRAIL_ALLOWED_ROOTS` directory boundaries for input, output (including multi-level new directories), and config paths, blocking symlink escapes.
- Atomic file writes via same-directory `0600` temp file + `rename`; refuses to overwrite the source file or an existing destination unless `overwrite: true` is explicitly passed.
- Supports in-memory content redaction (`scanTextContent`/`redactTextContent`), recursive directory batches (`scanLocalDirectory`/`redactLocalDirectory`), and declarative `.json` configs (`maskrail.config.json`) with `sha256:` allowlists and ReDoS-safe custom rules.
- Returns counts, rule summaries, and config transparency metadata without raw sensitive values.

## Usage

```ts
import { redactLocalTextFile, scanLocalTextFile } from '@maskrail/local-files'

const scan = await scanLocalTextFile({ inputPath: './server.log' })
console.log(scan.summary)

const redacted = await redactLocalTextFile({
  inputPath: './server.log',
  outputPath: './server.sanitized.log',
  allowedRoots: [process.cwd()],
})
console.log(redacted.outputPath, redacted.appliedFindingCount)
```

## Links

- Online web app: [www.maskrail.com](https://www.maskrail.com)
- Documentation: [doc.maskrail.com](https://doc.maskrail.com/en/tools/cli/)
- Source repository: [github.com/seakee/MaskRail](https://github.com/seakee/MaskRail)

## License

AGPL-3.0-only.
