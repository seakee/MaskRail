import type { RulePack } from '@maskrail/core'
import {
  buildAssignedSecretPattern,
  isDomainInsideRedactedSpan,
  isInsideRedactedUrlBase,
  isRedactedPlaceholderValue,
  validateAssignedSecretValue,
} from './redaction-guards.js'

const SENSITIVE_QUERY_KEY_PATTERN =
  /^(?:api[_-]?key|apikey|access[_-]?key|client[_-]?secret|token|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|secret|password|passwd|session[_-]?id|sid|csrf[_-]?token|xsrf[_-]?token|sig|signature|x-amz-signature|x-amz-security-token)$/i

export const generalPack: RulePack = {
  id: 'general',
  name: 'General',
  description: 'Common tokens, headers, emails, IPs, file paths, URLs, domains, timestamps, and versions.',
  defaultEnabled: true,
  examples: ['Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc.def', 'user@example.com', '192.168.1.23'],
  rules: [
    {
      id: 'authorization-header',
      name: 'Authorization Header',
      description: 'HTTP Authorization header with credentials.',
      risk: 'high',
      category: 'credential',
      pattern:
        /(?:(?<=")Authorization\s*:\s*[^"\\\n\r]+|(?<=')Authorization\s*:\s*[^'\\\n\r]+|(?<!["'])Authorization\s*:\s*(?:[^\n\r"'\\]|"[^"\\\n\r]*"|'[^'\\\n\r]*')+)/gi,
      placeholder: 'AUTHORIZATION',
      priority: 90,
      validate: (value) => {
        const colonIndex = value.indexOf(':')
        if (colonIndex === -1) return false
        return !isRedactedPlaceholderValue(value.slice(colonIndex + 1))
      },
      preserve: 'structure',
      examples: ['Authorization: Bearer abc.def.ghi'],
    },
    {
      id: 'basic-auth-header',
      name: 'Basic Auth Header',
      description: 'HTTP Basic Authorization header containing base64 credentials.',
      risk: 'high',
      category: 'credential',
      pattern: /Authorization\s*:\s*Basic\s+[A-Za-z0-9+/=]{12,}/gi,
      placeholder: 'BASIC_AUTH',
      priority: 95,
      preserve: 'structure',
      examples: ['Authorization: Basic dXNlcjpzZWNyZXRwYXNzd29yZA=='],
    },
    {
      id: 'bearer-token',
      name: 'Bearer Token',
      description: 'Bearer token value in logs or headers.',
      risk: 'high',
      category: 'credential',
      pattern: /Bearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
      placeholder: 'BEARER_TOKEN',
      priority: 25,
      preserve: 'structure',
      examples: ['Bearer abcdefghijklmnop.qrstuvwxyz.1234567890'],
    },
    {
      id: 'jwt',
      name: 'JWT',
      description: 'JSON Web Token.',
      risk: 'high',
      category: 'credential',
      pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      placeholder: 'JWT',
      priority: 40,
      preserve: 'none',
      examples: ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.signature999'],
    },
    {
      id: 'cookie-header',
      name: 'Cookie',
      description: 'HTTP Cookie header.',
      risk: 'high',
      category: 'credential',
      pattern:
        /(?:(?<=")(?:Set-)?Cookie\s*:\s*[^"\\\n\r]+|(?<=')(?:Set-)?Cookie\s*:\s*[^'\\\n\r]+|(?<!["'])(?:Set-)?Cookie\s*:\s*(?:[^\n\r"'\\]|"[^"\\\n\r]*"|'[^'\\\n\r]*')+)/gi,
      placeholder: 'COOKIE',
      priority: 90,
      validate: (value) => {
        const colonIndex = value.indexOf(':')
        if (colonIndex === -1) return false
        return !isRedactedPlaceholderValue(value.slice(colonIndex + 1))
      },
      preserve: 'structure',
      examples: ['Cookie: session=abc123; token=secret456'],
    },
    {
      id: 'private-key-block',
      name: 'Private Key',
      description: 'PEM private key block.',
      risk: 'high',
      category: 'credential',
      pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |)?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |EC |OPENSSH |DSA |)?PRIVATE KEY-----/g,
      placeholder: 'PRIVATE_KEY',
      priority: 100,
      preserve: 'none',
      examples: ['-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----'],
    },
    {
      id: 'ssh-public-key',
      name: 'SSH Public Key',
      description: 'SSH public key values can identify machines or accounts.',
      risk: 'medium',
      category: 'identity',
      pattern: /\b(?:ssh-rsa|ssh-ed25519|ecdsa-sha2-nistp\d+)\s+[A-Za-z0-9+/=]{40,}(?:\s+[^\n\r"'\\]+)?/g,
      placeholder: 'SSH_PUBLIC_KEY',
      priority: 15,
      preserve: 'structure',
      examples: ['ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakePublicKeyValueForTestingOnly user@example.com'],
    },
    {
      id: 'generic-api-key',
      name: 'Generic API Key',
      description: 'Generic API key assignment or JSON field.',
      risk: 'high',
      category: 'credential',
      pattern: buildAssignedSecretPattern('api[_-]?key|apikey|access[_-]?key|client[_-]?secret', 16),
      placeholder: 'API_KEY',
      priority: 1,
      validate: validateAssignedSecretValue,
      preserve: 'structure',
      examples: ['api_key=abc123456789abcdef123456789'],
    },
    {
      id: 'structured-secret-field',
      name: 'Structured Secret Field',
      description: 'JSON, YAML, TOML, or config field containing password, secret, token, or key material.',
      risk: 'high',
      category: 'credential',
      pattern: buildAssignedSecretPattern(
        'password|passwd|pass|secret|token|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key',
        12,
      ),
      placeholder: 'SECRET_FIELD',
      priority: 5,
      validate: validateAssignedSecretValue,
      preserve: 'structure',
      examples: ['"refresh_token": "abcdefghijklmnopqrstuvwxyz123456"'],
    },
    {
      id: 'email',
      name: 'Email',
      description: 'Email address.',
      risk: 'medium',
      category: 'identity',
      pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
      placeholder: 'EMAIL',
      preserve: 'partial',
      examples: ['user@example.com'],
    },
    {
      id: 'private-ipv4',
      name: 'Private IPv4',
      description: 'Private IPv4 address.',
      risk: 'medium',
      category: 'network',
      pattern: /\b(?:(?:10|127)\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])|192\.168)\.\d{1,3}\.\d{1,3}\b/g,
      placeholder: 'IP',
      validate: (value, input, match) => !isInsideRedactedUrlBase(value, input, match),
      preserve: 'structure',
      examples: ['192.168.1.23'],
    },
    {
      id: 'ipv4',
      name: 'IPv4',
      description: 'IPv4 address.',
      risk: 'medium',
      category: 'network',
      pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
      placeholder: 'IP',
      validate: (value, input, match) => !isInsideRedactedUrlBase(value, input, match),
      preserve: 'structure',
      examples: ['203.0.113.10'],
    },
    {
      id: 'file-path',
      name: 'File Path',
      description: 'Local file path that may include usernames or project names.',
      risk: 'medium',
      category: 'system',
      pattern: /(?:\/Users\/[^/\s:'",;<>|)]+|\/home\/[^/\s:'",;<>|)]+|[A-Z]:\\Users\\[^\\\s:'",;<>|)]+)/g,
      placeholder: 'PATH',
      validate: (value) => !/^(?:\/(?:Users|home)\/|[A-Za-z]:\\Users\\)\[USER\]$/.test(value),
      preserve: 'structure',
      examples: ['/Users/john/project/app'],
    },
    {
      id: 'url-sensitive-query',
      name: 'URL with Sensitive Query Parameter',
      description: 'HTTP(S) URL containing HTTP userinfo credentials or sensitive query parameters (tokens, keys, sessions, signatures).',
      risk: 'high',
      category: 'credential',
      pattern:
        /https?:\/\/(?:[^\s"'<>,;()@/?:\\]+:[^\s"'<>,;()@/?\\]+@[^\s"'<>,;()?\\]+(?:\?[^\s"'<>,;()\\]+)?|[^\s"'<>,;()?\\]+\?[^\s"'<>,;()\\]+)/gi,
      placeholder: 'URL_SENSITIVE_QUERY',
      priority: 85,
      validate: (value) => {
        const userinfoMatch = /^https?:\/\/([^:\s"'<>,;()@/?\\]+):([^@\s"'<>,;()/?\\]+)@/i.exec(value)
        const hasUnredactedUserinfo =
          userinfoMatch !== null &&
          !userinfoMatch[1].includes('[REDACTED_') &&
          !userinfoMatch[2].includes('[REDACTED_')
        if (hasUnredactedUserinfo) {
          return true
        }
        const queryIndex = value.indexOf('?')
        if (queryIndex === -1) {
          return false
        }
        const rawQuery = value.slice(queryIndex + 1)
        if (/^\[REDACTED_[A-Z0-9_]+\]$/.test(rawQuery)) {
          return false
        }
        const hashIndex = rawQuery.indexOf('#')
        const query = hashIndex === -1 ? rawQuery : rawQuery.slice(0, hashIndex)
        if (!query || /^\[REDACTED_[A-Z0-9_]+\]$/.test(query)) {
          return false
        }
        for (const segment of query.split('&')) {
          const eqIndex = segment.indexOf('=')
          if (eqIndex <= 0) {
            continue
          }
          const rawKey = segment.slice(0, eqIndex)
          const rawVal = segment.slice(eqIndex + 1)
          if (!rawVal || isRedactedPlaceholderValue(rawVal) || /\[REDACTED_[A-Z0-9_]+\]/.test(rawVal)) {
            continue
          }
          let decodedKey = rawKey
          try {
            decodedKey = decodeURIComponent(rawKey)
          } catch {
            decodedKey = rawKey
          }
          if (SENSITIVE_QUERY_KEY_PATTERN.test(rawKey) || SENSITIVE_QUERY_KEY_PATTERN.test(decodedKey)) {
            return true
          }
        }
        return false
      },
      preserve: 'structure',
      examples: ['https://api.example.com/v1/export?api_key=demo_tok_1234567890&user=alice'],
    },
    {
      id: 'url-with-query',
      name: 'URL with Query String',
      description: 'URL containing query parameters or HTTP userinfo credentials that may include secrets.',
      risk: 'medium',
      category: 'network',
      pattern:
        /https?:\/\/(?:[^\s"'<>,;()@/?:\\]+:[^\s"'<>,;()@/?\\]+@[^\s"'<>,;()?\\]+(?:\?[^\s"'<>,;()\\]+)?|[^\s"'<>,;()?\\]+\?[^\s"'<>,;()\\]+)/gi,
      placeholder: 'URL_QUERY',
      priority: 35,
      validate: (value) => {
        const userinfoMatch = /^https?:\/\/([^:\s"'<>,;()@/?\\]+):([^@\s"'<>,;()/?\\]+)@/i.exec(value)
        const hasUnredactedUserinfo =
          userinfoMatch !== null &&
          !userinfoMatch[1].includes('[REDACTED_') &&
          !userinfoMatch[2].includes('[REDACTED_')

        let hasUnredactedQuery = false
        const queryIndex = value.indexOf('?')
        if (queryIndex !== -1) {
          const rawQuery = value.slice(queryIndex + 1)
          if (!/\[REDACTED_[A-Z0-9_]+\]|\d{3}\*{4}\d{4}|\d{6}\*{8,12}[0-9Xx]|\*{3}@|\.x\.x\b/.test(rawQuery)) {
            const hashIndex = rawQuery.indexOf('#')
            const query = hashIndex === -1 ? rawQuery : rawQuery.slice(0, hashIndex)
            hasUnredactedQuery = query.split('&').some((segment) => {
              if (!segment) {
                return false
              }
              const eqIndex = segment.indexOf('=')
              const val = eqIndex === -1 ? segment : segment.slice(eqIndex + 1)
              if (!val) {
                return false
              }
              return !isRedactedPlaceholderValue(val) && !val.includes('***@') && !val.includes('.x.x')
            })
          }
        }

        return hasUnredactedUserinfo || hasUnredactedQuery
      },
      narrowOnOverlap: (candidate, overlappingAccepted) => {
        const queryOffset = candidate.value.indexOf('?')
        if (queryOffset === -1) {
          return null
        }
        const queryStart = candidate.start + queryOffset
        if (overlappingAccepted.end <= queryStart) {
          return {
            start: queryStart,
            end: candidate.end,
            value: candidate.value.slice(queryOffset),
          }
        }
        return null
      },
      preserve: 'structure',
      examples: ['https://example.com/callback?token=abc123'],
    },
    {
      id: 'account-id',
      name: 'Account ID',
      description: 'Account, user, organization, tenant, or workspace identifier.',
      risk: 'medium',
      category: 'identity',
      pattern: /\b(?:account|acct|user|uid|org|organization|tenant|workspace)[_-]?id\b\s*[:=]\s*["']?[A-Za-z0-9._-]{6,}["']?/gi,
      placeholder: 'ACCOUNT_ID',
      preserve: 'structure',
      examples: ['account_id=acct_123456789'],
    },
    {
      id: 'domain',
      name: 'Domain',
      description: 'Domain-like value.',
      risk: 'low',
      category: 'network',
      pattern: /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|dev|cn|app|cloud|local)\b/gi,
      placeholder: 'DOMAIN',
      validate: (value, input, match) => !isDomainInsideRedactedSpan(value, input, match),
      preserve: 'none',
      examples: ['api.example.com'],
    },
    {
      id: 'timestamp',
      name: 'Timestamp',
      description: 'ISO-like timestamp.',
      risk: 'low',
      category: 'metadata',
      pattern: /\b\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g,
      placeholder: 'TIMESTAMP',
      preserve: 'none',
      examples: ['2026-06-06T16:30:00Z'],
    },
    {
      id: 'version',
      name: 'Version-like Value',
      description: 'Semantic version-like value.',
      risk: 'low',
      category: 'metadata',
      pattern: /\bv?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?\b/g,
      placeholder: 'VERSION',
      validate: (value, input, match) => !isInsideRedactedUrlBase(value, input, match),
      preserve: 'none',
      examples: ['v1.2.3'],
    },
  ],
}
