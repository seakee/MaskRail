export const zhRulePackLabels: Record<string, { name: string; description: string }> = {
  general: {
    name: '通用',
    description: '常见令牌、请求头、邮箱、IP、文件路径、URL、域名、时间戳和版本号。',
  },
  'ai-api': {
    name: 'AI API',
    description: 'OpenAI 兼容服务和 AI 编程工具的 API Key。',
  },
  'ai-tools': {
    name: 'AI 工具',
    description: 'Claude Code、Codex、MCP 和 AI 开发工具日志。',
  },
  github: {
    name: 'GitHub',
    description: 'GitHub 个人访问令牌、细粒度令牌和 OAuth 令牌。',
  },
  'dev-saas': {
    name: '开发与 SaaS',
    description: 'GitLab、npm、PyPI、Linear、Datadog、SendGrid、Resend、Twilio 与 Shopify 凭据。',
  },
  cloud: {
    name: '云服务',
    description: '云服务凭证和连接字符串。',
  },
  payments: {
    name: '支付',
    description: '支付服务商密钥和账单服务凭证。',
  },
  docker: {
    name: 'Docker',
    description: '日志或 compose 文件中常见的容器与基础设施密钥。',
  },
  kubernetes: {
    name: 'Kubernetes',
    description: 'Kubernetes Secret 清单和 kubeconfig 凭证。',
  },
  nginx: {
    name: 'Nginx',
    description: 'Nginx 与反向代理访问日志中常见的请求密钥。',
  },
  env: {
    name: 'ENV',
    description: '.env 和 shell 风格的敏感变量赋值。',
  },
  web: {
    name: 'Web',
    description: 'Web 请求、会话、OAuth 和前端配置值。',
  },
  webhook: {
    name: 'Webhook',
    description: '常见服务的 Webhook URL 和机器人令牌。',
  },
  china: {
    name: '中国个人信息',
    description: '带校验算法的中国大陆手机号、居民身份证号、统一社会信用代码与带标签护照号。',
  },
  'pii-us': {
    name: '美国个人信息',
    description: '经 SSA 号段规则校验的美国 SSN 与美国电话号码。',
  },
  'pii-eu-uk': {
    name: '欧盟与英国个人信息',
    description: 'ISO 13616 MOD-97 校验的 IBAN 银行账号、英国 NINO 与带标签欧盟 VAT 税号。',
  },
}

export function getRulePackLabel(pack: { id: string; name: string; description: string }, locale: string) {
  return locale === 'zh-CN' ? (zhRulePackLabels[pack.id] ?? pack) : pack
}
