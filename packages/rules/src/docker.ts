import type { RulePack } from '@maskrail/core'

export const dockerPack: RulePack = {
  id: 'docker',
  name: 'Docker',
  description: 'Container and infrastructure secrets commonly pasted in logs or compose files.',
  defaultEnabled: true,
  examples: ['postgres://user:pass@db.local:5432/app', 'redis://:secret@127.0.0.1:6379/0'],
  rules: [
    {
      id: 'database-url',
      name: 'Database URL',
      description: 'Database connection URL that may include credentials.',
      risk: 'high',
      category: 'credential',
      pattern: /\b(?:postgres|postgresql|mysql|mariadb|mongodb(?:\+srv)?|sqlserver):\/\/[^\s"'<>\\]+/gi,
      placeholder: 'DATABASE_URL',
      priority: 85,
      preserve: 'none',
      examples: ['postgres://user:pass@db.local:5432/app'],
    },
    {
      id: 'redis-url',
      name: 'Redis URL',
      description: 'Redis connection URL that may include credentials.',
      risk: 'high',
      category: 'credential',
      pattern: /\bredis(?:s)?:\/\/[^\s"'<>\\]+/gi,
      placeholder: 'REDIS_URL',
      priority: 85,
      preserve: 'none',
      examples: ['redis://:secret@127.0.0.1:6379/0'],
    },
  ],
}
