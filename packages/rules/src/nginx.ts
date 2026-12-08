import type { RulePack } from '@maskrail/core'

export const nginxPack: RulePack = {
  id: 'nginx',
  name: 'Nginx',
  description: 'Nginx and reverse proxy access log values that commonly leak request secrets.',
  defaultEnabled: true,
  examples: ['GET /api/login?token=abcdefghijklmnopqrstuvwxyz123456 HTTP/1.1', 'X-Forwarded-For: 203.0.113.10, 10.0.0.5'],
  rules: [
    {
      id: 'nginx-request-target-query',
      name: 'Nginx Request Target Query',
      description: 'HTTP request target in an access log containing sensitive query parameters.',
      risk: 'high',
      category: 'credential',
      pattern: /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\S+\?(?=\S*(?:token|api[_-]?key|key|secret|session|sid|code|state|auth|password)=)\S+\s+HTTP\/\d(?:\.\d)?/gi,
      placeholder: 'NGINX_QUERY',
      priority: 85,
      preserve: 'structure',
      examples: ['GET /api/login?token=abcdefghijklmnopqrstuvwxyz123456 HTTP/1.1'],
    },
    {
      id: 'x-forwarded-for-header',
      name: 'X-Forwarded-For Header',
      description: 'Forwarded client IP chain.',
      risk: 'medium',
      category: 'network',
      pattern: /X-Forwarded-For\s*:\s*(?:(?:\d{1,3}\.){3}\d{1,3})(?:\s*,\s*(?:(?:\d{1,3}\.){3}\d{1,3}))*/gi,
      placeholder: 'FORWARDED_IPS',
      priority: 25,
      preserve: 'none',
      examples: ['X-Forwarded-For: 203.0.113.10, 10.0.0.5'],
    },
  ],
}
