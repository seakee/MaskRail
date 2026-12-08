# @maskrail/local-files

Local UTF-8 file scanning, redaction, and symlink-safe directory boundary checks (`MASKRAIL_ALLOWED_ROOTS`) shared by [`@maskrail/cli`](https://www.npmjs.com/package/@maskrail/cli) and [`@maskrail/mcp`](https://www.npmjs.com/package/@maskrail/mcp).

## Features

- Scans and redacts local UTF-8 files using `@maskrail/core` and `@maskrail/rules`.
- Enforces realpath-resolved `MASKRAIL_ALLOWED_ROOTS` directory boundaries for both input and output paths, blocking symlink escapes.
- Refuses to overwrite the source file or an existing destination unless `overwrite: true` is explicitly passed.
- Returns counts and rule summaries without printing raw sensitive values.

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
