# 规则覆盖

本文记录当前内置规则包的检测覆盖范围、保守设计边界、已知误报风险及后续规则规划。

## 内置规则包总览

当前共内置 **16 个规则包 / 95 条高精规则**，分为 **13 个全球通用安全规则包（86 条）** 与 **3 个区域化个人敏感信息（PII）规则包（9 条）**：

### 全球通用安全规则包（默认全语言启用）

- `general`（18 条）：HTTP 认证请求头、Bearer 令牌、JWT、Cookie、PEM 私钥块、SSH 公钥、通用 API 密钥、结构化凭据字段、电子邮箱、公私网 IPv4、本机文件路径、带查询参数的 URL、账号 ID、域名、时间戳与版本号。
- `ai-api`（9 条）：OpenAI、Anthropic / Claude、Gemini、OpenRouter、Hugging Face、Groq、Perplexity、Replicate 与 xAI API 密钥。
- `ai-tools`（3 条）：Claude Code、Codex、MCP 服务令牌、AI 工具会话 ID 及 MCP 环境变量凭据。
- `github`（1 条）：GitHub 个人访问令牌（PAT）、细粒度令牌及 OAuth 令牌格式。
- `dev-saas`（10 条）：GitLab（PAT/Deploy/Runner/Job）、npm、PyPI、Linear、Datadog、SendGrid、Resend、Twilio（Account SID / Auth Token）与 Shopify 访问令牌。
- `cloud`（17 条）：AWS 访问密钥与会话令牌、Azure Storage 连接串、Google 服务账号私钥与邮箱、S3 地址、Cloudflare API 密钥、阿里云 AccessKey ID/Secret、腾讯云 SecretId/SecretKey、Supabase、Vercel、DigitalOcean、HashiCorp Vault 与 Doppler 凭据。
- `payments`（4 条）：Stripe 密钥（Secret / Restricted / Publishable）、Stripe Webhook 签名密钥（`whsec_`），以及通过 Luhn 算法校验的支付卡号（保留后四位）。
- `docker`（2 条）：数据库与 Redis 连接地址。
- `kubernetes`（4 条）：Kubernetes Secret 资源清单、选定 Secret 数据字段以及 kubeconfig 私钥数据与令牌。
- `nginx`（2 条）：包含敏感参数名的请求查询串以及 `X-Forwarded-For` 转发 IP 请求头。
- `env`（2 条）：`.env` 敏感键值配置行与 `.npmrc` 仓库认证令牌。
- `web`（6 条）：OAuth 客户端密钥、会话 ID、访问/刷新令牌赋值、OAuth 回调地址、Sentry DSN 与认证令牌。
- `webhook`（8 条）：通用 Webhook 地址、Slack / Discord / 飞书（Lark）/ 企业微信（WeCom）/ 钉钉（DingTalk）Webhook 地址，以及 Slack 与 Telegram 机器人令牌。

### 区域化个人敏感信息（PII）规则包（按界面语言或区域按需默认启用）

- `china`（4 条，`CN` / `zh-CN`）：中国大陆 11 位手机号（严格边界约束）、GB 11643-1999 数学校验居民身份证号、GB 32100-2015 数学校验统一社会信用代码（USCC）与带上下文标签的中国护照号。
- `pii-us`（2 条，`US` / `en`）：经 SSA 号段规则校验的美国社会安全号（SSN）与北美格式电话号码。
- `pii-eu-uk`（3 条，`EU`、`UK` / `en`、`de`、`fr` 等）：ISO 13616 长度与 MOD-97 校验的 IBAN 国际银行账号、经 HMRC 前缀规则校验的英国国民保险号（NINO）与带上下文标签的欧盟 VAT 税号。

## 语言与区域默认适配策略

为了在降低跨语言误报率的同时保持开箱即用的脱敏覆盖，MaskRail 默认按当前界面语言或运行环境自动组合规则包：

- **中文界面（`zh-CN`）**：默认启用全部 13 个全球规则包 + `china` 规则包；`pii-us` 与 `pii-eu-uk` 可在规则面板一键勾选。
- **英文界面（`en`）**：默认启用全部 13 个全球规则包 + `pii-us` + `pii-eu-uk` 规则包，避免英文日志中的普通 11 位数字被误判为中国手机号；`china` 可在规则面板一键勾选。
- **CLI / MCP**：未传 `--packs` / `rulePackIds` 时自动读取 `--locale` / `--region`（或系统环境 `LC_ALL` / `LANG`）；显式传入 `--packs` 时始终优先于语言与区域默认值。

## 核心敏感类型与规则映射

- **API 密钥与服务凭据**：由厂商专用规则包（`ai-api`、`dev-saas`、`cloud`、`payments`、`github`）及 `general` 通用密钥赋值规则覆盖。
- **认证请求头与会话令牌**：由 `authorization-header`、`basic-auth-header`、`bearer-token`、`jwt`、`cookie-header` 及 HTTP 头之外的访问/刷新令牌赋值规则覆盖。
- **私钥与基础设施配置**：由 PEM 私钥块、Google 服务账号私钥字段、`kubernetes` Secret 清单与 kubeconfig 凭据、`env` 敏感配置行及 `.npmrc` 令牌规则覆盖。
- **数据库连接与 Webhook**：由 `docker`（Database URL / Redis URL）与 `webhook` 规则包覆盖。
- **网络与主机上下文**：由 `ipv4`、`private-ipv4`、`url-with-query`、OAuth 回调地址、Nginx 敏感查询串以及常见 macOS / Linux / Windows 本地用户路径规则覆盖。
- **结构化个人身份与支付信息**：由 `email`、区域化 PII 规则包（`china`、`pii-us`、`pii-eu-uk`，结合 GB 11643 / GB 32100 / ISO 13616 MOD-97 / SSA / HMRC 校验）以及通过 Luhn 校验的 `payment-card-number` 覆盖。

## 保守策略与边界说明

- **Nginx 访问日志**：覆盖含敏感参数的请求查询串与转发 IP 请求头；状态码、User-Agent 与 Referer 仍视为常规诊断元数据。
- **AI 编程工具日志**：已覆盖 Claude Code、Codex 与 MCP 的常见令牌与会话 ID；新增工具专有格式将按需持续补充。
- **非结构化自然语言姓名与住址**：MaskRail 文本引擎基于高确定性规则与数学校验算法，刻意不依赖泛化正则猜测自由文本中的个人姓名或街道住址，以避免高误报率；涉及复杂合同或扫描文档时建议人工复核或结合视觉打码工具。
- **视觉脱敏边界**：图片与 PDF 脱敏采用本地画布与光栅化视觉遮挡（无文本层残留），与文本正则规则引擎互补而非相互替代。
## 已知误报风险

- `domain`、`timestamp` 与 `version` 属于低风险元数据规则，容易命中常规排障诊断文本。
- `structured-secret-field` 依赖敏感字段名与最小长度约束，仍可能匹配文档或测试样例中的占位假值。
- `kubernetes-secret-kind` 按设计会脱敏整段 Secret 资源清单，优先保证凭据安全而非保留清单诊断细节。
- `url-with-query` 将包含查询参数的链接归为中风险，因为鉴权令牌常被直接拼接在查询参数中。
- `payment-card-number` 已结合 Luhn 校验算法降低误报，但对外发布财务或账单相关日志前仍建议人工复核。

## 后续规则规划

- 为 Claude Code、Codex 与 MCP 服务端配置补充更多厂商专用测试样例。
- 在误报风险可控的前提下，评估为 Nginx `Referer` 与 `User-Agent` 字段补充精细化规则。
- 面向超大体积日志引入可选的浏览器 Web Worker 后台扫描支持。
- 完善逐规则独立测试样例集，降低社区贡献与审查新规则的门槛。
