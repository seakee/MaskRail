import type { RulePack } from '@maskrail/core'

export const chinaPack: RulePack = {
  id: 'china',
  name: 'China',
  description: 'China-specific private data patterns.',
  defaultEnabled: true,
  examples: ['13800138000', '11010119900307451X'],
  rules: [
    {
      id: 'china-mobile-phone',
      name: 'China Mobile Phone',
      description: 'Mainland China mobile phone number.',
      risk: 'medium',
      category: 'identity',
      pattern: /\b1[3-9]\d{9}\b/g,
      placeholder: 'CN_PHONE',
      preserve: 'partial',
      examples: ['13800138000'],
    },
    {
      id: 'china-id-card',
      name: 'China Resident ID Card',
      description: 'Mainland China resident identity card number.',
      risk: 'high',
      category: 'identity',
      pattern: /\b[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g,
      placeholder: 'CN_ID_CARD',
      priority: 40,
      preserve: 'partial',
      examples: ['11010119900307451X'],
    },
  ],
}
