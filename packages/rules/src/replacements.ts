import {
  maskChinaId,
  maskChinaPhone,
  maskEmail,
  maskFilePath,
  maskIp,
  type RedactionRule,
  type RulePack,
} from '@maskrail/core'

type Replacement = NonNullable<RedactionRule['replace']>

function token(placeholder: string, index: number) {
  return `[REDACTED_${placeholder}_${index}]`
}

function replaceAssignedValue(value: string, replacement: string) {
  if (/^[^:=：]+[:=：]\s*\\"(?:\\\\(?:\\\\|\\"|[^"\\\s])|\\[^"\\\s]|[^"\\\s])+\\"$/.test(value)) {
    return value.replace(
      /^([^:=：]+[:=：]\s*\\")((?:\\\\(?:\\\\|\\"|[^"\\\s])|\\[^"\\\s]|[^"\\\s])+)(\\")$/,
      `$1${replacement}$3`,
    )
  }
  if (/^[^:=：]+[:=：]\s*"(?:\\[^\s]|[^"\\\s])+"$/.test(value)) {
    return value.replace(/^([^:=：]+[:=：]\s*")((?:\\[^\s]|[^"\\\s])+)(")$/, `$1${replacement}$3`)
  }
  if (/^[^:=：]+[:=：]\s*'[^'\s]+'$/.test(value)) {
    return value.replace(/^([^:=：]+[:=：]\s*')([^'\s]+)(')$/, `$1${replacement}$3`)
  }
  return value.replace(/^([^:=：]+[:=：]\s*(?:\\"|["'])?)([^"'\\\s,}#;]+)((?:\\"|["'])?)$/, `$1${replacement}$3`)
}

function replaceQuotedField(value: string, replacement: string) {
  return value.replace(/(:\s*")([\s\S]*)(")$/i, `$1${replacement}$3`)
}

function replaceEnvSecretLine(value: string, index: number) {
  return value.replace(
    /^(\n?[^=\s]+\s*=\s*)(?:(["'])([\s\S]+)\2|(.+))$/,
    (_, prefix: string, quote = '') => `${prefix}${quote}${token('ENV_SECRET', index)}${quote}`,
  )
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, '')
}

function assigned(placeholder: string): Replacement {
  return (value, index) => replaceAssignedValue(value, token(placeholder, index))
}

function replaceUrlQueryAndCredentials(value: string, index: number) {
  if (value.startsWith('?')) {
    return `?${token('QUERY', index)}`
  }
  if (/^https?:\/\/(?:[^/\s@]+@)?[A-Za-z0-9.-]+\.s3(?:[.-][A-Za-z0-9-]+)?\.amazonaws\.com\//i.test(value)) {
    return token('S3_URL', index)
  }
  let next = value.replace(
    /^(https?:\/\/)[^\s"'<>,;()@/?:\\]+:[^\s"'<>,;()@/?\\]+@/i,
    `$1${token('URL_CREDENTIALS', index)}@`,
  )
  const queryIndex = next.indexOf('?')
  if (queryIndex !== -1 && !/^\[REDACTED_[A-Z0-9_]+\]$/.test(next.slice(queryIndex + 1))) {
    next = `${next.slice(0, queryIndex)}?${token('QUERY', index)}`
  }
  return next
}

const replacements: Record<string, Replacement> = {
  email: (value) => maskEmail(value),
  ipv4: (value) => maskIp(value),
  'private-ipv4': (value) => maskIp(value),
  'file-path': (value) => maskFilePath(value),
  'china-mobile-phone': (value) => maskChinaPhone(value),
  'china-id-card': (value) => maskChinaId(value),
  'authorization-header': (value, index) =>
    value.replace(/(Authorization\s*:\s*)(.+)/i, `$1[REDACTED_AUTHORIZATION_${index}]`),
  'basic-auth-header': (value, index) =>
    value.replace(/(Authorization\s*:\s*Basic\s+).+/i, `$1[REDACTED_BASIC_AUTH_${index}]`),
  'bearer-token': (value, index) => value.replace(/Bearer\s+.+/i, `Bearer [REDACTED_BEARER_TOKEN_${index}]`),
  'cookie-header': (value, index) => value.replace(/((?:Set-)?Cookie\s*:\s*)(.+)/i, `$1[REDACTED_COOKIE_${index}]`),
  'private-key-block': (_value, index) => `[REDACTED_PRIVATE_KEY_${index}]`,
  'env-secret-line': replaceEnvSecretLine,
  'structured-secret-field': assigned('SECRET_FIELD'),
  'oauth-client-secret': assigned('OAUTH_CLIENT_SECRET'),
  'session-id': assigned('SESSION_ID'),
  'token-assignment': assigned('TOKEN'),
  'generic-api-key': assigned('API_KEY'),
  'aws-secret-access-key': assigned('AWS_SECRET_ACCESS_KEY'),
  'aws-session-token': assigned('AWS_SESSION_TOKEN'),
  'cloudflare-api-token': assigned('CLOUDFLARE_API_TOKEN'),
  'sentry-auth-token': assigned('SENTRY_AUTH_TOKEN'),
  'npmrc-auth-token': (value, index) =>
    value.replace(
      /(:_authToken\s*=\s*["']?)[A-Za-z0-9+/=._-]+(["']?)/i,
      `$1${token('NPM_AUTH_TOKEN', index)}$2`,
    ),
  'google-service-account-private-key': (value, index) =>
    replaceQuotedField(value, token('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', index)),
  'google-service-account-client-email': (value) =>
    replaceQuotedField(value, maskEmail(value.match(/"([^"]+@[^"]+)"/)?.[1] ?? value)),
  'kubernetes-secret-data-field': (value, index) =>
    value.replace(/(^\s*[A-Za-z0-9_.-]+\s*:\s*)([A-Za-z0-9+/=]{12,})/m, `$1${token('KUBERNETES_SECRET_DATA', index)}`),
  'aws-access-key-id': (value, index) =>
    /^(AKIA|ASIA)/.test(value) ? `${value.slice(0, 4)}[REDACTED_AWS_ACCESS_KEY_ID_${index}]` : value,
  'url-sensitive-query': replaceUrlQueryAndCredentials,
  'url-with-query': replaceUrlQueryAndCredentials,
  'har-sensitive-pair': (value, index) =>
    value.replace(/^("value"\s*:\s*")((?:\\.|[^"\\\r\n])+)(")$/, `$1${token('HAR_SECRET', index)}$3`),
  'har-cookie-object': (value, index) =>
    value.replace(/^("value"\s*:\s*")((?:\\.|[^"\\\r\n])+)(")$/, `$1${token('HAR_COOKIE', index)}$3`),
  'nginx-request-target-query': (value, index) =>
    value.replace(/(\s+\S+?)\?([^\s]+)/, `$1?[REDACTED_QUERY_${index}]`),
  'account-id': (value, index) =>
    value.replace(/([:=]\s*["']?)([A-Za-z0-9._-]{6,})(["']?)/, `$1[REDACTED_ACCOUNT_ID_${index}]$3`),
  'ssh-public-key': (value, index) =>
    value.replace(/^(ssh-[a-z0-9-]+|ecdsa-[a-z0-9-]+)\s+.+/i, `$1 [REDACTED_SSH_PUBLIC_KEY_${index}]`),
  'openai-api-key': (value, index) =>
    value.startsWith('sk-') ? `sk-[REDACTED_OPENAI_API_KEY_${index}]` : token('OPENAI_API_KEY', index),
  'anthropic-api-key': (value, index) =>
    value.startsWith('sk-ant-') ? `sk-ant-[REDACTED_ANTHROPIC_API_KEY_${index}]` : token('ANTHROPIC_API_KEY', index),
  'stripe-secret-key': (value, index) =>
    value.replace(/^((?:sk|rk)_(?:live|test)_).+$/i, `$1[REDACTED_STRIPE_SECRET_KEY_${index}]`),
  'stripe-webhook-secret': (value, index) =>
    value.replace(/^(whsec_).+$/i, `$1[REDACTED_STRIPE_WEBHOOK_SECRET_${index}]`),
  'slack-token': (value, index) => value.replace(/^(xox[a-z]-).+$/i, `$1[REDACTED_SLACK_TOKEN_${index}]`),
  'alibaba-cloud-access-key-id': (value, index) =>
    value.replace(/^(LTAI).+$/, `$1[REDACTED_ALIBABA_ACCESS_KEY_ID_${index}]`),
  'alibaba-cloud-access-key-secret': assigned('ALIBABA_ACCESS_KEY_SECRET'),
  'tencent-cloud-secret-id': (value, index) =>
    value.replace(/^(AKID).+$/, `$1[REDACTED_TENCENT_SECRET_ID_${index}]`),
  'tencent-cloud-secret-key': assigned('TENCENT_SECRET_KEY'),
  'supabase-token': (value, index) =>
    value.includes('=') || value.includes(':')
      ? replaceAssignedValue(value, token('SUPABASE_SECRET', index))
      : token('SUPABASE_SECRET', index),
  'vercel-token': assigned('VERCEL_TOKEN'),
  'datadog-api-key': assigned('DATADOG_KEY'),
  'twilio-auth-token': assigned('TWILIO_AUTH_TOKEN'),
  'china-passport': (value, index) =>
    value.replace(/([:=：]\s*["']?)(?:[EGDSP]\d{8}|(?:E[A-HJ-NP-Z]|PE|SE|DE)\d{7})(["']?)/i, `$1${token('CN_PASSPORT', index)}$2`),
  'eu-vat-number': assigned('EU_VAT_ID'),
  'mcp-server-token': assigned('MCP_TOKEN'),
  'ai-tool-session-id': assigned('AI_TOOL_SESSION_ID'),
  'mcp-config-command-env': assigned('MCP_ENV_SECRET'),
  'payment-card-number': (value, index) => `[REDACTED_CARD_${index}_LAST4_${digitsOnly(value).slice(-4)}]`,
  'jp-my-number': (value, index) =>
    value.replace(/(\d{4}[- ]?\d{4}[- ]?\d{4})(["']?)$/, `${token('JP_MY_NUMBER', index)}$2`),
  'jp-corporate-number': (value, index) =>
    value.replace(/([Tt]?\d(?:[- ]?\d){12})(["']?)$/, `${token('JP_CORPORATE_NUMBER', index)}$2`),
  'kr-rrn': (value, index) =>
    value.replace(/(\d{6}[- ]?[1-8]\d{6})(["']?)$/, `${token('KR_RRN', index)}$2`),
  'kr-brn': (value, index) =>
    value.replace(/(\d{3}[- ]?\d{2}[- ]?\d{5})(["']?)$/, `${token('KR_BRN', index)}$2`),
  'tw-ubn': (value, index) =>
    value.replace(/(\d{4}[- ]?\d{4})(["']?)$/, `${token('TW_UBN', index)}$2`),
  'de-steuer-id': (value, index) =>
    value.replace(/(\d(?:[- ]?\d){10})(["']?)$/, `${token('DE_STEUER_ID', index)}$2`),
  'br-cpf': (value, index) =>
    value.replace(/(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(["']?)$/, `${token('BR_CPF', index)}$2`),
  'br-cnpj': (value, index) =>
    value.replace(
      /([A-Za-z0-9]{2}\.?[A-Za-z0-9]{3}\.?[A-Za-z0-9]{3}\/?[A-Za-z0-9]{4}-?\d{2})(["']?)$/,
      `${token('BR_CNPJ', index)}$2`,
    ),
}

export function withRuleReplacements(pack: RulePack): RulePack {
  return {
    ...pack,
    rules: pack.rules.map((rule) => ({
      ...rule,
      replace: replacements[rule.id] ?? rule.replace,
    })),
  }
}
