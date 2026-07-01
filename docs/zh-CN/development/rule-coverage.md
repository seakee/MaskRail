# 规则覆盖

这里记录当前内置规则的覆盖范围、已知边界和后续规则工作。

## 覆盖摘要

当前内置规则包：

- `general`：headers、Bearer tokens、JWT、cookies、private keys、SSH public keys、generic API keys、structured secret fields、emails、IPs、paths、URLs with query strings、account IDs、domains、timestamps、versions。
- `ai-api`：OpenAI、Anthropic / Claude、Gemini、OpenRouter。
- `ai-tools`：Claude Code、Codex、MCP server tokens、AI tool session IDs、MCP env secrets。
- `github`：GitHub PAT 和 fine-grained token 格式。
- `cloud`：AWS access keys、AWS secret/session tokens、Azure Storage connection strings、Google service account private key/client email、S3 URLs、Cloudflare API token/key assignments。
- `payments`：Stripe secret、restricted、publishable keys，以及通过 Luhn 校验的支付卡号。
- `docker`：database URLs 和 Redis URLs。
- `kubernetes`：Kubernetes Secret manifests、选定 Secret data fields、kubeconfig key data 和 tokens。
- `nginx`：带敏感参数名的 request-target query strings 和 `X-Forwarded-For` headers。
- `env`：`.env` secret lines 和 `.npmrc` auth tokens。
- `web`：OAuth client secrets、session IDs、access/refresh token assignments、OAuth callback URLs、Sentry DSNs 和 auth tokens。
- `webhook`：generic webhooks、Slack webhooks、Discord webhooks、Telegram bot tokens、Slack tokens、Feishu/Lark webhooks、WeCom webhooks。
- `china`：中国大陆手机号和居民身份证号。

## 已实现 P0 需求

- API Key：由供应商专用 AI 规则和通用赋值规则覆盖。
- Bearer Token：由 `bearer-token` 和 `authorization-header` 覆盖。
- JWT：由 `jwt` 覆盖。
- Cookie：由 `cookie-header` 覆盖。
- Authorization Header：由 `authorization-header` 和 `basic-auth-header` 覆盖。
- Email：由 `email` 覆盖。
- IP 和 private IP：由 `ipv4` 和 `private-ipv4` 覆盖。
- 带查询字符串的 URL / 私有 URL：由 `url-with-query` 和 OAuth callback URL 覆盖。
- File Path：覆盖常见 macOS、Linux 和 Windows 用户路径。
- Database URL / Redis URL：由 `docker` 覆盖。
- Webhook URL：由通用和供应商专用 webhook 规则覆盖。
- GitHub Token：由 `github-token` 覆盖。
- OpenAI / Anthropic / Gemini / OpenRouter keys：由 `ai-api` 覆盖。
- Telegram / Feishu / Lark / WeCom：由 `webhook` 覆盖。
- `.env` secret lines：由 `env-secret-line` 覆盖。
- Private Key：由 PEM private key block 和 Google service account private key field 覆盖。

## 近期补充的覆盖

- AWS Access Key ID、AWS Secret Access Key、AWS Session Token。
- Azure Storage connection strings。
- Google service account private keys 和 service account emails。
- Cloudflare API token/key assignments。
- S3 URLs。
- Stripe secret、restricted、publishable keys。
- 保留后四位的 Luhn-valid payment card numbers。
- Slack tokens 和 Slack incoming webhooks。
- Discord webhooks。
- Sentry DSNs 和 auth tokens。
- `.npmrc` registry auth tokens。
- Kubernetes Secret manifests、选定 Secret data fields、kubeconfig tokens/key data。
- 带敏感参数名的 Nginx request query strings。
- Claude Code / Codex / MCP 风格 session 和 server tokens。
- 中国居民身份证号。
- Basic Authorization headers。
- HTTP header 之外的 access token 和 refresh token assignments。

## 部分覆盖和保守选择

- Nginx 日志：覆盖 request query strings 和 forwarded IP headers；status codes、user agents、referers 仍视作通用元数据。
- Claude Code / Codex / MCP 日志：覆盖常见 token 和 session ID；未来工具专用格式可能仍需要新规则。
- 中文地址和姓名：刻意未实现，因为宽泛正则会在普通文本中产生高误报。
- 视觉脱敏和基于 OCR 的检测当前不在范围内。

## 已知误报风险

- `domain`、`timestamp` 和 `version` 是低风险元数据规则，可能匹配诊断文本。
- `structured-secret-field` 依赖敏感字段名和最小长度，但仍可能匹配示例中的假值。
- `kubernetes-secret-kind` 按设计会脱敏整个 Secret manifest block；这优先保证安全而不是诊断细节。
- `url-with-query` 将所有 query string 视作中风险，因为 token 常嵌入查询参数。
- `payment-card-number` 使用 Luhn 校验，但用户在发布财务相关日志前仍应复查。

## 下一步规则工作

- 为 Claude Code、Codex 和 MCP server config 添加更多供应商专用测试样例。
- 仅当误报风险可接受时，为 Nginx referer 和 user-agent 字段添加专用规则。
- 为超大日志添加可选 Web Worker 扫描。
- 添加逐规则测试样例，让社区规则贡献更容易审查。
