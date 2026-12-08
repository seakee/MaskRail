import type { RulePack } from '@maskrail/core'
import { usSsnCheck } from './validators.js'

export const piiUsPack: RulePack = {
  id: 'pii-us',
  name: 'US PII',
  description: 'United States personal identifiers (SSN and formatted US phone numbers).',
  defaultEnabled: true,
  scope: 'regional',
  regions: ['US'],
  locales: ['en-US', 'en'],
  examples: ['123-45-6789', '+1 (415) 555-0199'],
  rules: [
    {
      id: 'us-ssn',
      name: 'US Social Security Number',
      description: 'Formatted US SSN (NNN-NN-NNNN) validated against SSA area/group/serial rules.',
      risk: 'high',
      category: 'identity',
      pattern: /(?<![\dA-Za-z_.-])\d{3}-\d{2}-\d{4}(?![\dA-Za-z_.-])/g,
      placeholder: 'US_SSN',
      priority: 45,
      validate: usSsnCheck,
      preserve: 'none',
      examples: ['123-45-6789'],
    },
    {
      id: 'us-phone',
      name: 'US Phone Number',
      description: 'Formatted North American phone number with +1 country code or parenthesized area code.',
      risk: 'medium',
      category: 'identity',
      pattern: /(?<![\dA-Za-z_])(?:\+1[-.\s]?(?:\([2-9]\d{2}\)|[2-9]\d{2})|\([2-9]\d{2}\))[-.\s]?[2-9]\d{2}[-.\s]?\d{4}(?![\dA-Za-z_])/g,
      placeholder: 'US_PHONE',
      priority: 30,
      preserve: 'none',
      examples: ['+1 (415) 555-0199', '(212) 555-0148'],
    },
  ],
}
