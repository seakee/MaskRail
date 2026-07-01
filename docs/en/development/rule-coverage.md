# Rule Coverage

Use this page to review current built-in detection coverage, known limits, and planned rule work.

## Coverage summary

Current built-in rule packs:

- `general`: headers, Bearer tokens, JWTs, cookies, private keys, SSH public keys, generic API keys, structured secret fields, emails, IPs, paths, URLs with query strings, account IDs, domains, timestamps, versions.
- `ai-api`: OpenAI, Anthropic / Claude, Gemini, OpenRouter.
- `ai-tools`: Claude Code, Codex, MCP server tokens, AI tool session IDs, MCP env secrets.
- `github`: GitHub PAT and fine-grained token formats.
- `cloud`: AWS access keys, AWS secret/session tokens, Azure Storage connection strings, Google service account private key/client email, S3 URLs, Cloudflare API token/key assignments.
- `payments`: Stripe secret, restricted, and publishable keys, plus Luhn-valid payment card numbers.
- `docker`: database URLs and Redis URLs.
- `kubernetes`: Kubernetes Secret manifests, selected Secret data fields, kubeconfig key data and tokens.
- `nginx`: sensitive request-target query strings and `X-Forwarded-For` headers.
- `env`: `.env` secret lines and `.npmrc` auth tokens.
- `web`: OAuth client secrets, session IDs, access/refresh token assignments, OAuth callback URLs, Sentry DSNs and auth tokens.
- `webhook`: generic webhooks, Slack webhooks, Discord webhooks, Telegram bot tokens, Slack tokens, Feishu/Lark webhooks, WeCom webhooks.
- `china`: mainland China phone numbers and resident ID card numbers.

## Implemented P0 requirements

- API Key: covered by provider-specific AI rules and generic assignment rules.
- Bearer Token: covered by `bearer-token` and `authorization-header`.
- JWT: covered by `jwt`.
- Cookie: covered by `cookie-header`.
- Authorization Header: covered by `authorization-header` and `basic-auth-header`.
- Email: covered by `email`.
- IP and private IP: covered by `ipv4` and `private-ipv4`.
- URL with query string / private URL: covered by `url-with-query` and OAuth callback URL.
- File Path: covered for common macOS, Linux, and Windows user paths.
- Database URL / Redis URL: covered by `docker`.
- Webhook URL: covered by generic and provider-specific webhook rules.
- GitHub Token: covered by `github-token`.
- OpenAI / Anthropic / Gemini / OpenRouter keys: covered by `ai-api`.
- Telegram / Feishu / Lark / WeCom: covered by `webhook`.
- `.env` secret lines: covered by `env-secret-line`.
- Private Key: covered by PEM private key block and Google service account private key field.

## Recent coverage additions

- AWS Access Key ID, AWS Secret Access Key, AWS Session Token.
- Azure Storage connection strings.
- Google service account private keys and service account emails.
- Cloudflare API token/key assignments.
- S3 URLs.
- Stripe secret, restricted, and publishable keys.
- Luhn-valid payment card numbers with last-four preservation.
- Slack tokens and Slack incoming webhooks.
- Discord webhooks.
- Sentry DSNs and auth tokens.
- `.npmrc` registry auth tokens.
- Kubernetes Secret manifests, selected Secret data fields, and kubeconfig tokens/key data.
- Nginx request query strings with sensitive parameter names.
- Claude Code / Codex / MCP-style session and server tokens.
- China resident ID card numbers.
- Basic Authorization headers.
- Access token and refresh token assignments outside HTTP headers.

## Partial coverage and conservative choices

- Nginx logs: request query strings and forwarded IP headers are covered; status codes, user agents, and referers remain generic metadata only.
- Claude Code / Codex / MCP logs: common tokens and session IDs are covered; tool-specific future formats may still need new rules.
- Chinese addresses and names: intentionally not implemented because broad regexes would cause high false positives in normal text.
- Visual redaction and OCR-based detection are currently out of scope.

## Known false-positive risks

- `domain`, `timestamp`, and `version` are low-risk metadata rules and may match diagnostic text.
- `structured-secret-field` depends on sensitive field names and minimum length, but can still match fake values in examples.
- `kubernetes-secret-kind` redacts whole Secret manifest blocks by design; this preserves safety over diagnostic detail.
- `url-with-query` treats all query strings as medium risk, because tokens are often embedded in query parameters.
- `payment-card-number` uses Luhn validation, but users should still review finance-adjacent logs before publishing.

## Next rule work

- Add more provider-specific fixtures for Claude Code, Codex, and MCP server configs.
- Add dedicated rules for Nginx referer and user-agent fields only if false-positive risk is acceptable.
- Add optional Web Worker scanning for very large logs.
- Add per-rule fixtures to make community rule contributions easier to review.
