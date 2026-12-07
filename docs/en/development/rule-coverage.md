# Rule Coverage

This document describes built-in detection coverage, conservative design boundaries, known false-positive risks, and planned rule work.

## Built-in rule packs overview

MaskRail currently ships with **13 built-in rule packs**:

- `general`: HTTP auth headers, Bearer tokens, JWTs, cookies, PEM private keys, SSH public keys, generic API keys, structured secret fields, emails, IPv4 addresses, local file paths, URLs with query strings, account IDs, domains, timestamps, and versions.
- `ai-api`: OpenAI, Anthropic / Claude, Gemini, and OpenRouter API keys.
- `ai-tools`: Claude Code, Codex, MCP server tokens, AI tool session IDs, and MCP env secrets.
- `github`: GitHub personal access tokens (PAT), fine-grained tokens, and OAuth token formats.
- `cloud`: AWS access keys and secret/session tokens, Azure Storage connection strings, Google service account private keys and emails, S3 URLs, and Cloudflare API token/key assignments.
- `payments`: Stripe secret, restricted, and publishable keys, plus Luhn-valid payment card numbers (preserving the last four digits).
- `docker`: database URLs and Redis URLs.
- `kubernetes`: Kubernetes Secret manifests, selected Secret data fields, and kubeconfig private key data and tokens.
- `nginx`: request-target query strings with sensitive parameter names and `X-Forwarded-For` headers.
- `env`: `.env` secret lines and `.npmrc` registry auth tokens.
- `web`: OAuth client secrets, session IDs, access/refresh token assignments, OAuth callback URLs, Sentry DSNs, and auth tokens.
- `webhook`: generic webhooks, Slack, Discord, Feishu/Lark, and WeCom webhooks, plus Slack and Telegram bot tokens.
- `china`: mainland China mobile phone numbers and resident ID card numbers.

## Core sensitive types and rule mapping

- **API keys and provider credentials**: covered by provider-specific packs (`ai-api`, `cloud`, `payments`, `github`) and generic assignment rules in `general`.
- **Auth headers and session tokens**: covered by `authorization-header`, `basic-auth-header`, `bearer-token`, `jwt`, `cookie-header`, and non-header access/refresh token assignment rules.
- **Private keys and infrastructure configs**: covered by PEM private key blocks, Google service account key fields, `kubernetes` Secret manifests and kubeconfig credentials, `.env` secret lines, and `.npmrc` auth tokens.
- **Database URLs and webhooks**: covered by the `docker` and `webhook` packs.
- **Network and host context**: covered by `ipv4`, `private-ipv4`, `url-with-query`, OAuth callback URLs, Nginx sensitive query parameters, and common macOS, Linux, and Windows user file paths.
- **Identity and payment fields**: covered by `email`, `china` (mainland China mobile numbers and resident IDs), and Luhn-validated `payment-card-number`.

## Conservative choices and boundaries

- **Nginx access logs**: covers sensitive request query strings and forwarded IP headers; status codes, user agents, and referers remain generic metadata.
- **AI coding tool logs**: covers common tokens and session IDs for Claude Code, Codex, and MCP; emerging tool-specific formats will be added incrementally.
- **Chinese personal names and street addresses**: intentionally excluded because broad regexes create excessive false positives in normal text.
- **Non-text redaction**: visual masking and OCR-based detection are outside the scope of the text rule engine.

## Known false-positive risks

- `domain`, `timestamp`, and `version` are low-risk metadata rules that frequently match normal diagnostic text.
- `structured-secret-field` relies on sensitive field names and minimum length constraints, but may still match synthetic placeholder values in documentation or tests.
- `kubernetes-secret-kind` redacts entire Secret manifest blocks by design, prioritizing safety over preserving manifest details.
- `url-with-query` treats query strings as medium risk because credentials are often embedded in URL parameters.
- `payment-card-number` applies Luhn validation to reduce false positives, but users should still review finance-adjacent logs before sharing.

## Planned rule work

- Expand provider-specific test fixtures for Claude Code, Codex, and MCP server configs.
- Evaluate dedicated rules for Nginx `Referer` and `User-Agent` fields where false-positive risk remains acceptable.
- Add optional Web Worker background scanning for very large log files.
- Standardize per-rule fixture sets to streamline community rule contributions and reviews.
