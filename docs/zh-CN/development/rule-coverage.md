# 规则覆盖

本文记录当前内置规则包的检测覆盖范围、保守设计边界、已知误报风险及后续规则规划。

## 内置规则包总览

当前共内置 **13 个规则包**：

- `general`：HTTP 认证请求头、Bearer 令牌、JWT、Cookie、PEM 私钥块、SSH 公钥、通用 API 密钥、结构化凭据字段、电子邮箱、公私网 IPv4、本机文件路径、带查询参数的 URL、账号 ID、域名、时间戳与版本号。
- `ai-api`：OpenAI、Anthropic / Claude、Gemini 与 OpenRouter 接口密钥。
- `ai-tools`：Claude Code、Codex、MCP 服务令牌、AI 工具会话 ID 及 MCP 环境变量凭据。
- `github`：GitHub 个人访问令牌（PAT）、细粒度令牌及 OAuth 令牌格式。
- `cloud`：AWS 访问密钥与会话令牌、Azure Storage 连接串、Google 服务账号私钥与邮箱、S3 地址及 Cloudflare API 密钥赋值。
- `payments`：Stripe 密钥（Secret / Restricted / Publishable）以及通过 Luhn 算法校验的支付卡号（保留后四位）。
- `docker`：数据库与 Redis 连接地址。
- `kubernetes`：Kubernetes Secret 资源清单、选定 Secret 数据字段以及 kubeconfig 私钥数据与令牌。
- `nginx`：包含敏感参数名的请求查询串以及 `X-Forwarded-For` 转发 IP 请求头。
- `env`：`.env` 敏感键值配置行与 `.npmrc` 仓库认证令牌。
- `web`：OAuth 客户端密钥、会话 ID、访问/刷新令牌赋值、OAuth 回调地址、Sentry DSN 与认证令牌。
- `webhook`：通用 Webhook 地址、Slack / Discord / 飞书（Lark）/ 企业微信（WeCom）Webhook 地址，以及 Slack 与 Telegram 机器人令牌。
- `china`：中国大陆手机号与居民身份证号。

## 核心敏感类型与规则映射

- **API 密钥与服务凭据**：由各厂商专用规则包（`ai-api`、`cloud`、`payments`、`github`）及 `general` 通用密钥赋值规则覆盖。
- **认证请求头与会话令牌**：由 `authorization-header`、`basic-auth-header`、`bearer-token`、`jwt`、`cookie-header` 及 HTTP 头之外的访问/刷新令牌赋值规则覆盖。
- **私钥与基础设施配置**：由 PEM 私钥块、Google 服务账号私钥字段、`kubernetes` Secret 清单与 kubeconfig 凭据、`env` 敏感配置行及 `.npmrc` 令牌规则覆盖。
- **数据库连接与 Webhook**：由 `docker`（Database URL / Redis URL）与 `webhook` 规则包覆盖。
- **网络与主机上下文**：由 `ipv4`、`private-ipv4`、`url-with-query`、OAuth 回调地址、Nginx 敏感查询串以及常见 macOS / Linux / Windows 本地用户路径规则覆盖。
- **个人身份与支付信息**：由 `email`、`china`（中国大陆手机号与身份证号）以及通过 Luhn 校验的 `payment-card-number` 覆盖。

## 保守策略与边界说明

- **Nginx 访问日志**：覆盖含敏感参数的请求查询串与转发 IP 请求头；状态码、User-Agent 与 Referer 仍视为常规诊断元数据。
- **AI 编程工具日志**：已覆盖 Claude Code、Codex 与 MCP 的常见令牌与会话 ID；新增工具专有格式将按需持续补充。
- **中文姓名与住址**：刻意未纳入正则规则，避免在普通正文或业务日志中产生过高误报率。
- **非文本能力**：图像视觉脱敏与基于 OCR 的识别不在当前文本规则引擎覆盖范围内。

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
