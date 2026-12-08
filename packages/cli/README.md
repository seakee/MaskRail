# @maskrail/cli

Local-first CLI for scanning and redacting secrets in logs, `.env` configs, stack traces, and request dumps before sharing with AI tools or teammates.

## Quick Start

Run directly with `npx` (Node.js >= 20):

```bash
# Scan a local file (returns JSON summary only; never prints raw secrets)
npx -y @maskrail/cli scan --in ./server.log

# Redact into a sanitized local copy
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log

# Redact piped stdin (macOS clipboard one-liner)
pbpaste | npx -y @maskrail/cli redact --stdin | pbcopy

# CI / pre-commit gate (exit 0 clean, 2 findings, 1 error)
npx -y @maskrail/cli scan --dir ./logs --fail-on-findings --min-risk high

# Batch redact a directory
npx -y @maskrail/cli redact --dir ./logs --out-dir ./logs-sanitized --glob "**/*.log"

# List built-in rule packs
npx -y @maskrail/cli rule-packs
```

Or install globally:

```bash
npm install -g @maskrail/cli
maskrail redact --in ./server.log --out ./server.sanitized.log
```

## Safety Guarantees

- Runs 100% locally with zero network requests.
- Never prints raw matched secret values or raw file content to stdout.
- Refuses to overwrite the source file or an existing destination unless `--overwrite` is explicitly passed.
- Supports optional directory boundaries via `--roots <dir1:dir2>` or `MASKRAIL_ALLOWED_ROOTS`.

## Links

- Online web app (Text, Image & PDF): [www.maskrail.com](https://www.maskrail.com)
- Documentation: [doc.maskrail.com/en/tools/cli/](https://doc.maskrail.com/en/tools/cli/)
- Source repository: [github.com/seakee/MaskRail](https://github.com/seakee/MaskRail)

## License

AGPL-3.0-only.
