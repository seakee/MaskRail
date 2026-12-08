# @maskrail/rules

Built-in developer secret and PII redaction rule packs for [MaskRail](https://github.com/seakee/MaskRail).

## Install

```bash
pnpm add @maskrail/core @maskrail/rules
```

## Usage

```ts
import { redactText, scanText } from '@maskrail/core'
import { getRulesForLocale, getRulesFromPacks } from '@maskrail/rules'

// Locale-aware defaults: all 13 global packs + matching regional PII packs
const rules = getRulesForLocale('en')
const findings = scanText('email=ops@example.test', rules)
const { output } = redactText('email=ops@example.test', findings)
```

## Exports

- `rulePacks`: 16 built-in rule packs (95 rules) — 13 global packs (`general`, `ai-api`, `ai-tools`, `github`, `dev-saas`, `cloud`, `payments`, `docker`, `kubernetes`, `nginx`, `env`, `web`, `webhook`) and 3 regional PII packs (`china`, `pii-us`, `pii-eu-uk`).
- `getDefaultPackIdsForLocale(options?)` / `getRulesForLocale(options?)`: resolves global packs plus regional PII packs for a BCP 47 `locale` or explicit `regions` (`['CN', 'US', 'EU', 'UK']`).
- `resolveLocaleRegions(locale?)` / `detectSystemLocale()`: locale-to-region resolution helpers.
- `getEnabledRulePacks(enabledPackIds)` / `getRulesFromPacks(enabledPackIds?)`: pack and rule filters (parameterless `getRulesFromPacks()` stays backward compatible with all default-enabled packs).
- Mathematical PII validators: `luhnCheck`, `cnIdCardCheck`, `cnUsccCheck`, `ibanCheck`, `usSsnCheck`, `ukNinoCheck`.
- Types: `RulePack`, `RulePackScope`, `LocalePackOptions`.
## Limitations

- Rules reduce accidental secret exposure but cannot guarantee 100% detection. Always review sanitized output before sharing.

## License

`AGPL-3.0-only`. See [LICENSE](LICENSE).
