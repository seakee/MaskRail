# @maskrail/core

Browser-safe, zero-dependency text scanning and redaction engine for [MaskRail](https://github.com/seakee/MaskRail).

## Install

```bash
pnpm add @maskrail/core
```

Pair with `@maskrail/rules` for built-in developer secret and PII rule packs:

```bash
pnpm add @maskrail/core @maskrail/rules
```

## Usage

```ts
import { redactText, scanText } from '@maskrail/core'
import { getRulesFromPacks } from '@maskrail/rules'

const input = 'Authorization: Bearer example_token_value'
const rules = getRulesFromPacks()
const findings = scanText(input, rules)
const { output, appliedFindings } = redactText(input, findings)
```

## Exports

- `scanText(input, rules)`: scans UTF-8 text and resolves overlapping matches by risk, priority, length, and position.
- `redactText(input, findings)`: applies enabled findings and returns `{ output, appliedFindings }`.
- Masking helpers: `maskValue`, `maskEmail`, `maskFilePath`, `maskIp`, `maskChinaPhone`, `maskChinaId`.
- Types: `Finding`, `RedactionRule`, `RiskLevel`, `RulePack`.

## Limitations

- Automated detection can produce false positives and false negatives and cannot guarantee 100% recall. Always review sanitized output before sharing.
- This package handles text only (no network calls, no Node.js-only runtime dependencies).

## License

`AGPL-3.0-only`. See [LICENSE](LICENSE).
