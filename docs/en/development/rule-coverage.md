# Rule Coverage

This document describes built-in detection coverage, conservative design boundaries, known false-positive risks, and planned rule work.

## Built-in rule packs overview

MaskRail currently ships with **20 built-in rule packs / 116 high-precision rules**, organized into **13 global security & secret packs (93 rules)** and **7 regional PII packs (23 rules)**:

### Global security & secret packs (enabled by default across all locales)

- `general` (19): HTTP auth headers, Bearer tokens, JWTs, cookies, PEM private keys, SSH public keys, generic API keys, structured secret fields (including escaped JSON assignments in HAR bodies), emails, IPv4 addresses, local file paths, URLs with sensitive query parameters (high risk) and general URLs with query strings (medium risk), account IDs, domains, timestamps, and versions.
- `ai-api` (9): OpenAI, Anthropic / Claude, Gemini, OpenRouter, Hugging Face, Groq, Perplexity, Replicate, and xAI API keys.
- `ai-tools` (3): Claude Code, Codex, MCP server tokens, AI tool session IDs, and MCP env secrets.
- `github` (1): GitHub personal access tokens (PAT), fine-grained tokens, and OAuth token formats.
- `dev-saas` (14): GitLab (PAT/Deploy/Runner/Job), npm, PyPI, Linear, Datadog, SendGrid, Resend, Twilio (Account SID & Auth Token), Shopify, PlanetScale (`pscale_tkn_`), Neon (`napi_`), Grafana (`glsa_`), and Postman (`PMAK-`) access tokens.
- `cloud` (17): AWS access keys and secret/session tokens, Azure Storage connection strings, Google service account private keys and emails, S3 URLs, Cloudflare API tokens/keys, Alibaba Cloud AccessKey ID/Secret, Tencent Cloud SecretId/SecretKey, Supabase, Vercel, DigitalOcean, HashiCorp Vault, and Doppler tokens.
- `payments` (4): Stripe secret, restricted, publishable, and webhook signing (`whsec_`) keys, plus Luhn-valid payment card numbers (preserving the last four digits).
- `docker` (2): database URLs and Redis URLs.
- `kubernetes` (4): Kubernetes Secret manifests, selected Secret data fields, and kubeconfig private key data and tokens.
- `nginx` (2): request-target query strings with sensitive parameter names and `X-Forwarded-For` headers.
- `env` (2): `.env` secret lines and `.npmrc` registry auth tokens.
- `web` (8): OAuth client secrets, session IDs, access/refresh token assignments (including escaped JSON), OAuth callback URLs, Sentry DSNs, auth tokens, plus W3C HAR 1.2 sensitive header/param pairs (`har-sensitive-pair`) and cookie objects (`har-cookie-object`).
- `webhook` (8): generic webhooks, Slack, Discord, Feishu/Lark, WeCom, and DingTalk webhooks, plus Slack and Telegram bot tokens.

### Regional PII packs (enabled by default based on UI locale or region)

- `china` (4, `CN` / `zh-CN`, `zh-Hans`, `zh`): mainland China 11-digit mobile numbers (strict boundary guards), GB 11643-1999 checksum-validated resident ID cards, GB 32100-2015 checksum-validated Unified Social Credit Codes (USCC), and context-labeled passport numbers.
- `pii-us` (2, `US` / `en-US`, `en`): US Social Security Numbers validated against SSA area/group/serial exclusions, and North American phone numbers.
- `pii-eu-uk` (6, `EU`, `UK` / `en-GB`, `en`, `de`, `fr`, `es`, `it`, `nl`, `pt`): ISO 13616 length and MOD-97 checksum-validated IBANs, HMRC-prefix-validated UK National Insurance Numbers (NINO), context-labeled EU VAT IDs, context-labeled German Steuer-IDs (ISO 7064 MOD 11,10 & BZSt frequency rules), 15-character French NIR numbers (Corsica `2A`/`2B` & MOD-97 key), and uppercase Spanish DNI/NIE identifiers (MOD-23 control letter).
- `pii-jp` (3, `JP` / `ja`, `ja-JP`): context-labeled 12-digit Japan My Numbers (official mod-11 check digit), context-labeled 13-digit Japan Corporate / `T`-prefixed Invoice Registration Numbers (NTA mod-9 check digit), and `070`/`080`/`090` mobile phone numbers.
- `pii-kr` (3, `KR` / `ko`, `ko-KR`): South Korea Resident / Foreigner Registration Numbers (Gregorian birth date validation; pre-2020 native/foreigner checksum when unlabeled, post-Oct-2020 random numbers supported when labeled), hyphenated or labeled 10-digit Business Registration Numbers (NTS checksum), and `010` mobile phone numbers.
- `pii-tw` (3, `TW` / `zh-TW`, `zh-HK`, `zh-MO`, `zh-Hant`): Taiwan National ID & new/legacy ARC numbers (MOI irregular letter table mod-10 checksum), context-labeled 8-digit Unified Business Numbers (MOF 2023 mod-5 checksum with 7th-digit `7` rule), and `09XX` mobile phone numbers.
- `pii-latam` (2, `BR` / `pt-BR`): formatted or labeled 11-digit Brazil CPF and 14-character Brazil CNPJ (dual mod-11 check digits, including the 2026 alphanumeric CNPJ format).

## Locale & region default adaptation

To keep out-of-the-box detection accurate while preventing cross-locale false positives, MaskRail adapts default regional PII packs automatically:

- **English UI (`en`)**: enables all 13 global packs + `pii-us` + `pii-eu-uk` by default (preventing bare numeric IDs in English logs from matching East Asian phone patterns); all other regional packs remain one click away in the rule panel.
- **Simplified Chinese (`zh-CN` / `zh-Hans`)**: enables all 13 global packs + `china` by default.
- **Traditional Chinese (`zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant-*`)**: resolves via longest BCP 47 subtag prefix to `pii-tw` (`TW`) without pulling Mainland `china`.
- **Japanese / Korean / Brazilian Portuguese (`ja` / `ko` / `pt-BR`)**: enable `pii-jp`, `pii-kr`, and `pii-latam` respectively; bare `pt` / `pt-PT` and `de`/`fr`/`es`/`en-GB` resolve to `pii-eu-uk`.
- **CLI / MCP**: when `--packs` / `rulePackIds` is omitted, MaskRail resolves defaults from `--locale` / `--region` (or system `LC_ALL` / `LANG`); explicit `--packs` / `rulePackIds` always overrides locale/region defaults.

## Core sensitive types and rule mapping

- **API keys and provider credentials**: covered by provider-specific packs (`ai-api`, `dev-saas`, `cloud`, `payments`, `github`) and generic assignment rules in `general`.
- **Auth headers and session tokens**: covered by `authorization-header`, `basic-auth-header`, `bearer-token`, `jwt`, `cookie-header`, W3C HAR 1.2 `har-sensitive-pair` / `har-cookie-object`, and non-header access/refresh token assignment rules.
- **Private keys and infrastructure configs**: covered by PEM private key blocks, Google service account key fields, `kubernetes` Secret manifests and kubeconfig credentials, `.env` secret lines, and `.npmrc` auth tokens.
- **Database URLs and webhooks**: covered by the `docker` and `webhook` packs.
- **Network and host context**: covered by `ipv4`, `private-ipv4`, `url-sensitive-query`, `url-with-query`, OAuth callback URLs, Nginx sensitive query parameters, and common macOS, Linux, and Windows user file paths.
- **Structured identity and payment fields**: covered by `email`, 7 regional PII packs (`china`, `pii-us`, `pii-eu-uk`, `pii-jp`, `pii-kr`, `pii-tw`, `pii-latam` with statutory checksum validation and higher priority than payment cards for 13–19 digit IDs), and Luhn-validated `payment-card-number`.

## Conservative choices and boundaries

- **Nginx access logs**: covers sensitive request query strings, forwarded IP headers, and full HTTP(S) URLs with sensitive query parameters in fields such as `Referer`; status codes and user agents remain generic metadata.
- **AI coding tool logs**: covers common tokens and session IDs for Claude Code, Codex, and MCP; emerging tool-specific formats will be added incrementally.
- **Unstructured personal names and street addresses**: MaskRail's text engine relies on deterministic rules and mathematical validators rather than noisy regex guessing on free-form names or addresses; review prose documents manually or pair with visual redaction for scanned documents.
- **Visual redaction boundary**: image and PDF redaction operate via local canvas/rasterized visual masking (stripping selectable text layers) and complement rather than replace deterministic text rules.
## Known false-positive risks

- `domain`, `timestamp`, and `version` are low-risk metadata rules that frequently match normal diagnostic text.
- `structured-secret-field` relies on sensitive field names and minimum length constraints, but may still match synthetic placeholder values in documentation or tests.
- `kubernetes-secret-kind` redacts entire Secret manifest blocks by design, prioritizing safety over preserving manifest details.
- `url-sensitive-query` classifies HTTP(S) URLs with credential, token, session, or signature parameters as high risk and redacts the entire query string fail-closed; `url-with-query` keeps generic query strings at medium risk to preserve readability under high-risk filters.
- `payment-card-number` applies Luhn validation to reduce false positives, but users should still review finance-adjacent logs before sharing.

## Planned rule work

- Expand provider-specific test fixtures for Claude Code, Codex, and MCP server configs.
- Evaluate dedicated rules for Nginx `Referer` and `User-Agent` fields where false-positive risk remains acceptable.
- Add optional Web Worker background scanning for very large log files.
- Standardize per-rule fixture sets to streamline community rule contributions and reviews.
