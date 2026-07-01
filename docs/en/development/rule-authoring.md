# Rule Authoring

A MaskRail rule is a TypeScript object grouped into a rule pack.

## Rule format

```ts
export type RedactionRule = {
  id: string
  name: string
  description: string
  risk: 'high' | 'medium' | 'low'
  category: string
  pattern: RegExp
  placeholder: string
  priority?: number
  validate?: (value: string, input: string, match: RegExpExecArray) => boolean
  replace?: (value: string, index: number) => string
  preserve?: 'none' | 'partial' | 'structure'
  examples?: string[]
}
```

## Rule pack format

```ts
export type RulePack = {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  rules: RedactionRule[]
  examples: string[]
}
```

## Built-in rule packs

- `general`: common headers, tokens, private keys, emails, IPs, file paths, account IDs, domains, timestamps, and versions.
- `ai-api`: OpenAI-compatible, Anthropic, Gemini, and OpenRouter keys.
- `ai-tools`: Claude Code, Codex, MCP, and AI developer tool log values.
- `github`: GitHub token formats.
- `cloud`: AWS, Azure, Google service account, Cloudflare, and S3-related values.
- `payments`: Stripe keys and Luhn-valid payment card numbers.
- `docker`: database and Redis URLs common in container logs.
- `kubernetes`: Kubernetes Secret manifests and kubeconfig credentials.
- `nginx`: Nginx and reverse proxy request log values.
- `env`: `.env` and shell-style secret assignments.
- `web`: OAuth, session, and callback URL values.
- `webhook`: generic webhook URLs and bot tokens.
- `china`: China-specific formats.

## Risk levels

- `high`: credentials, tokens, cookies, private keys, database URLs, webhook URLs.
- `medium`: identity, network, local paths, private URLs.
- `low`: metadata that may help fingerprint an environment.

## Naming

- Use lowercase kebab-case IDs.
- Use clear human-readable names.
- Use specific categories such as `credential`, `identity`, `network`, `system`, or `metadata`.
- Use `priority` only when a provider-specific rule must beat a broader generic rule with the same risk level.
- Use `validate` for broad candidate patterns that need extra checks, such as Luhn validation for payment cards.
- Use `replace` when a rule must preserve structure, such as masking only the value side of an assignment.

## Examples

Every rule should include fake examples. Never use a real token, even if it is expired or revoked.

Use:

```txt
Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890
```

Do not use:

```txt
Authorization: Bearer real-production-token
```

## Testing

Add pure engine tests under `packages/core/src/*.test.ts`. Add built-in rule and replacement integration tests under `packages/rules/src/*.test.ts`.

At minimum, test:

- A value that should match.
- Repeated values use stable placeholders.
- Overlapping rules do not corrupt output.
- Redacted output does not contain enabled high-risk original values.
- Each new rule has at least one fake example that matches its own pattern.

Run:

```bash
pnpm test
pnpm build
```

## Avoid broad regexes

Overly broad patterns create false positives and can remove useful diagnostic context.

Prefer:

- Provider-specific prefixes.
- Required minimum lengths.
- Anchors around field names for generic secrets.
- Separate high-confidence rules from low-confidence rules.
- Keep broad YAML/JSON assignment rules anchored to sensitive field names.
- Prefer validator functions over broader regexes when format validation can reduce false positives.

## Pull Request Checklist

- Include fake examples.
- Include tests.
- Explain false positive risk.
- Do not include real secrets.
- Do not add remote content processing.
