# @maskrail/rules

Built-in developer secret and PII redaction rule packs for [MaskRail](https://github.com/seakee/MaskRail).

## Install

```bash
pnpm add @maskrail/core @maskrail/rules
```

## Usage

```ts
import { redactText, scanText } from '@maskrail/core'
import { getEnabledRulePacks, getRulesFromPacks, rulePacks } from '@maskrail/rules'

const rules = getRulesFromPacks()
const findings = scanText('email=ops@example.test', rules)
const { output } = redactText('email=ops@example.test', findings)
```

## Exports

- `rulePacks`: all built-in rule packs (`general`, `ai-api`, `ai-tools`, `github`, `cloud`, `payments`, `docker`, `kubernetes`, `nginx`, `env`, `web`, `webhook`, `china`).
- `getEnabledRulePacks(enabledPackIds)`: filters packs by ID.
- `getRulesFromPacks(enabledPackIds?)`: returns flattened rules for the selected (or default-enabled) packs.
- Type: `RulePack`.

## Limitations

- Rules reduce accidental secret exposure but cannot guarantee 100% detection. Always review sanitized output before sharing.

## License

`AGPL-3.0-only`. See [LICENSE](LICENSE).
