import type { RulePack } from '@maskrail/core'
import { isRedactedPlaceholderValue, stripMatchingQuotes } from './redaction-guards.js'

export const envPack: RulePack = {
  id: 'env',
  name: 'ENV',
  description: '.env and shell-style secret assignments.',
  defaultEnabled: true,
  examples: ['PASSWORD=super-secret-value', 'API_KEY=abc123456789abcdef'],
  rules: [
    {
      id: 'env-secret-line',
      name: '.env Secret Line',
      description: 'Environment variable assignment containing password, key, secret, or token.',
      risk: 'high',
      category: 'credential',
      pattern: /(^|\n)[A-Z0-9_.-]*(?:PASSWORD|PASSWD|API_?KEY|SECRET|TOKEN|PRIVATE_?KEY)[A-Z0-9_.-]*\s*=\s*(?:"(?:\\.|[^"\\\r\n])+"|'[^'\r\n]+'|[^\s#]+)/gi,
      placeholder: 'ENV_SECRET',
      priority: 25,
      validate: (value, input, match) => {
        const eqIndex = value.indexOf('=')
        if (eqIndex === -1) return false
        const rhs = value.slice(eqIndex + 1)
        if (isRedactedPlaceholderValue(rhs)) {
          return false
        }
        const trimmedRhs = stripMatchingQuotes(rhs)
        if (
          /^(?:Bearer|Basic|Token|Digest)$/i.test(trimmedRhs) &&
          /^[ \t]+\[REDACTED_[A-Z0-9_]+\](?=[ \t]*(?:#|\r|\n|$))/.test(input.slice(match.index + value.length))
        ) {
          return false
        }
        return true
      },
      preserve: 'structure',
      examples: ['DATABASE_PASSWORD=hunter2'],
    },
    {
      id: 'npmrc-auth-token',
      name: '.npmrc Auth Token',
      description: 'npm registry auth token line.',
      risk: 'high',
      category: 'credential',
      pattern: /\/\/[^\s:=]+\/?:_authToken\s*=\s*(?:"[A-Za-z0-9+/=._-]{16,}"|'[A-Za-z0-9+/=._-]{16,}'|[A-Za-z0-9+/=._-]{16,})/gi,
      placeholder: 'NPM_AUTH_TOKEN',
      priority: 85,
      preserve: 'structure',
      examples: ['//registry.npmjs.org/:_authToken=npm_abcdefghijklmnopqrstuvwxyz123456'],
    },
  ],
}
