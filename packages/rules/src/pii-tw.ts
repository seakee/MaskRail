import type { RulePack } from '@maskrail/core'
import { twNationalIdCheck, twUbnCheck } from './validators.js'

export const piiTwPack: RulePack = {
  id: 'pii-tw',
  name: 'Taiwan PII',
  description:
    'Taiwan personal and business identifiers (National ID / ARC, Unified Business Number, and mobile phone numbers).',
  defaultEnabled: false,
  scope: 'regional',
  regions: ['TW'],
  locales: ['zh-tw', 'zh-hk', 'zh-mo', 'zh-hant', 'zh-hant-tw', 'zh-hant-hk', 'zh-hant-mo'],
  examples: ['A123456789', '統一編號: 24536806', '0912-345-678'],
  rules: [
    {
      id: 'tw-national-id',
      name: 'Taiwan National ID / UI Number',
      description: 'Taiwan National ID or Resident Certificate (UI) number validated via MOI checksum.',
      risk: 'high',
      category: 'identity',
      pattern: /\b[A-Z](?:[1289]|[A-D])\d{8}\b/g,
      placeholder: 'TW_NATIONAL_ID',
      priority: 55,
      validate: twNationalIdCheck,
      preserve: 'none',
      examples: ['A123456789', 'A800000014'],
    },
    {
      id: 'tw-ubn',
      name: 'Taiwan Unified Business Number',
      description: 'Context-labeled 8-digit Taiwan Unified Business Number (UBN) validated via MOF mod-5 checksum.',
      risk: 'medium',
      category: 'identity',
      pattern:
        /["']?(?:統一編號|统一编号|統編|统编|\bubn\b|\btax[_ -]?id\b)(?:["']?[ \t\u3000]*[:=：][ \t\u3000]*|[ \t\u3000]+)["']?(\d{4}[- ]?\d{4})(?![\dA-Za-z_]|-\d)["']?/gi,
      placeholder: 'TW_UBN',
      priority: 45,
      validate: (_value, _input, match) => twUbnCheck(match?.[1] ?? _value),
      preserve: 'structure',
      examples: ['統一編號: 24536806', 'ubn=10458574'],
    },
    {
      id: 'tw-mobile-phone',
      name: 'Taiwan Mobile Phone',
      description: 'Taiwan 09XX mobile phone number with optional +886 country code.',
      risk: 'medium',
      category: 'identity',
      pattern: /(?<![\dA-Za-z_+-])(?:\+886[- ]?0?|0)9\d{2}[- ]?\d{3}[- ]?\d{3}(?![\dA-Za-z_]|-\d)/g,
      placeholder: 'TW_PHONE',
      priority: 30,
      preserve: 'none',
      examples: ['0912-345-678', '+886-912-345-678'],
    },
  ],
}
