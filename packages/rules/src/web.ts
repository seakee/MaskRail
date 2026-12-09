import type { RulePack } from '@maskrail/core'
import {
  buildAssignedSecretPattern,
  extractEnclosingFlatJsonObject,
  isRedactedPlaceholderValue,
  validateAssignedSecretValue,
} from './redaction-guards.js'

const HAR_SENSITIVE_EXACT_NAMES: Record<string, true> = {
  authorization: true,
  'proxy-authorization': true,
  cookie: true,
  'set-cookie': true,
  'x-api-key': true,
  apikey: true,
  'x-auth-token': true,
  'x-csrf-token': true,
  'x-xsrf-token': true,
  'x-amz-security-token': true,
  'x-amz-credential': true,
  'x-amz-signature': true,
  'cf-access-jwt-assertion': true,
  'x-access-token': true,
  'x-refresh-token': true,
  'x-session-id': true,
  signature: true,
  sig: true,
  access_key: true,
  'access-key': true,
  accesskey: true,
  private_key: true,
  'private-key': true,
  'stripe-signature': true,
  'x-hub-signature': true,
  'x-hub-signature-256': true,
  'x-slack-signature': true,
  'x-webhook-signature': true,
  'x-signature': true,
}

const HAR_SENSITIVE_NAME_PATTERN =
  /(?:^|[._-])(?:sess(?:ion)?|sid|csrf|xsrf|token|secret|api[_-]?key|access[_-]?key|private[_-]?key|passwd|password|auth|sig(?:nature)?)(?:$|[._-])|(?:session|sessid|token|secret|csrf|xsrf|passwd|password|apikey|api_key|api-key|accesskey|access_key|access-key|private_key|private-key|signature|oauth)/i

function decodeMatchedJsonString(rawInner: string | undefined): string | null {
  if (!rawInner) {
    return null
  }
  try {
    const decoded: unknown = JSON.parse(`"${rawInner}"`)
    return typeof decoded === 'string' ? decoded : null
  } catch {
    return null
  }
}

export const webPack: RulePack = {
  id: 'web',
  name: 'Web',
  description: 'Web requests, HAR 1.2 headers/cookies/params, sessions, OAuth, and frontend configuration values.',
  defaultEnabled: true,
  examples: ['client_secret=secretvalue1234567890', 'https://app.example.com/callback?code=abc&state=secret'],
  rules: [
    {
      id: 'oauth-client-secret',
      name: 'OAuth Client Secret',
      description: 'OAuth client secret assignment.',
      risk: 'high',
      category: 'credential',
      pattern: buildAssignedSecretPattern('(?:oauth[_-]?)?client[_-]?secret', 16),
      placeholder: 'OAUTH_CLIENT_SECRET',
      priority: 50,
      validate: validateAssignedSecretValue,
      preserve: 'structure',
      examples: ['client_secret=secretvalue1234567890'],
    },
    {
      id: 'session-id',
      name: 'Session ID',
      description: 'Session identifier assignment in logs or request dumps.',
      risk: 'high',
      category: 'credential',
      pattern: buildAssignedSecretPattern('session[_-]?id|sid', 16),
      placeholder: 'SESSION_ID',
      priority: 45,
      validate: validateAssignedSecretValue,
      preserve: 'structure',
      examples: ['session_id=sess_1234567890abcdef'],
    },
    {
      id: 'token-assignment',
      name: 'Access / Refresh Token Assignment',
      description: 'Access token or refresh token assignment outside Authorization headers.',
      risk: 'high',
      category: 'credential',
      pattern: buildAssignedSecretPattern('access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token', 16),
      placeholder: 'TOKEN',
      priority: 35,
      validate: validateAssignedSecretValue,
      preserve: 'structure',
      examples: ['refresh_token=abcdefghijklmnopqrstuvwxyz123456'],
    },
    {
      id: 'oauth-code-url',
      name: 'OAuth Callback URL',
      description: 'OAuth callback URL containing code, state, or token query parameters.',
      risk: 'high',
      category: 'credential',
      pattern: /https?:\/\/[^\s"'<>,;()\\?]+\?(?=[^\s"'<>,;()\\]*(?:code|state|token|access_token|refresh_token)=)[^\s"'<>,;()\\]+/gi,
      placeholder: 'OAUTH_CALLBACK_URL',
      priority: 87,
      preserve: 'structure',
      examples: ['https://app.example.com/callback?code=abc123&state=secret'],
    },
    {
      id: 'sentry-dsn',
      name: 'Sentry DSN',
      description: 'Sentry DSN URL containing project auth information.',
      risk: 'high',
      category: 'credential',
      pattern: /https?:\/\/[A-Za-z0-9]+(?:@[A-Za-z0-9.-]+)?@[^/\s"'<>,;()\\]+\/\d+\b(?:\?[^\s"'<>,;()\\]*)?/gi,
      placeholder: 'SENTRY_DSN',
      priority: 89,
      preserve: 'none',
      examples: ['https://abcdef1234567890@o123456.ingest.sentry.io/9876543'],
    },
    {
      id: 'sentry-auth-token',
      name: 'Sentry Auth Token',
      description: 'Sentry auth token assignment.',
      risk: 'high',
      category: 'credential',
      pattern: /\bSENTRY_AUTH_TOKEN\b\s*[:=]\s*["']?[A-Za-z0-9._-]{20,}["']?/gi,
      placeholder: 'SENTRY_AUTH_TOKEN',
      priority: 60,
      preserve: 'structure',
      examples: ['SENTRY_AUTH_TOKEN=abcdefghijklmnopqrstuvwxyz1234567890'],
    },
    {
      id: 'har-sensitive-pair',
      name: 'HAR Sensitive Header / Param Value',
      description: 'Sensitive HTTP header, cookie, or query/form parameter value inside W3C HAR 1.2 JSON entries.',
      risk: 'high',
      category: 'credential',
      pattern: /"value"\s*:\s*"((?:\\.|[^"\\\r\n])+)"/g,
      placeholder: 'HAR_SECRET',
      priority: 115,
      validate: (value, input, match) => {
        const matchedValue = decodeMatchedJsonString(match[1])
        if (!matchedValue || matchedValue.trim().length === 0 || isRedactedPlaceholderValue(matchedValue)) {
          return false
        }
        const obj = extractEnclosingFlatJsonObject(input, match.index, match.index + value.length)
        if (!obj || typeof obj.name !== 'string') {
          return false
        }
        const normalizedName = obj.name.trim().toLowerCase()
        if (!normalizedName) {
          return false
        }
        return (
          Object.hasOwn(HAR_SENSITIVE_EXACT_NAMES, normalizedName) ||
          HAR_SENSITIVE_NAME_PATTERN.test(normalizedName)
        )
      },
      preserve: 'structure',
      examples: ['{"name":"authorization","value":"Bearer demo_har_token_1234567890abcdef"}'],
    },
    {
      id: 'har-cookie-object',
      name: 'HAR Cookie Object Value',
      description:
        'Cookie value inside W3C HAR 1.2 request/response cookies[] objects (identified by httpOnly, sameSite, or expires sibling keys).',
      risk: 'high',
      category: 'credential',
      pattern: /"value"\s*:\s*"((?:\\.|[^"\\\r\n])+)"/g,
      placeholder: 'HAR_COOKIE',
      priority: 112,
      validate: (value, input, match) => {
        const matchedValue = decodeMatchedJsonString(match[1])
        if (!matchedValue || matchedValue.trim().length === 0 || isRedactedPlaceholderValue(matchedValue)) {
          return false
        }
        const obj = extractEnclosingFlatJsonObject(input, match.index, match.index + value.length)
        if (!obj || typeof obj.name !== 'string') {
          return false
        }
        return 'httpOnly' in obj || 'sameSite' in obj || 'expires' in obj
      },
      preserve: 'structure',
      examples: ['{"name":"_acme_u","value":"opaque_cookie_demo_998877","httpOnly":true}'],
    },
  ],
}
