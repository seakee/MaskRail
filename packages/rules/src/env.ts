import type { RulePack } from '@maskrail/core'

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
      priority: 65,
      preserve: 'structure',
      examples: ['//registry.npmjs.org/:_authToken=npm_abcdefghijklmnopqrstuvwxyz123456'],
    },
  ],
}
