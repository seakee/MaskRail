import type { RulePack } from '@maskrail/core'
import { jpCorporateNumberCheck, jpMyNumberCheck } from './validators.js'

export const piiJpPack: RulePack = {
  id: 'pii-jp',
  name: 'Japan PII',
  description:
    'Japan personal and corporate identifiers (checksummed My Number, Corporate Number, and mobile phone numbers).',
  defaultEnabled: false,
  scope: 'regional',
  regions: ['JP'],
  locales: ['ja', 'ja-jp'],
  examples: ['マイナンバー: 1234-5678-9018', '法人番号: 7123456789012', '090-1234-5678'],
  rules: [
    {
      id: 'jp-my-number',
      name: 'Japan My Number',
      description: 'Context-labeled 12-digit Japan My Number (Individual Number) validated via official mod-11 checksum.',
      risk: 'high',
      category: 'identity',
      pattern:
        /["']?(?:マイナンバー|個人番号|\bmy[_ -]?number\b)(?:["']?[ \t\u3000]*[:=：][ \t\u3000]*|[ \t\u3000]+)["']?(\d{4}[- ]?\d{4}[- ]?\d{4})(?![\dA-Za-z_]|-\d)["']?/gi,
      placeholder: 'JP_MY_NUMBER',
      priority: 55,
      validate: (_value, _input, match) => jpMyNumberCheck(match?.[1] ?? _value),
      preserve: 'structure',
      examples: ['マイナンバー: 1234-5678-9018', 'my_number=100000000030'],
    },
    {
      id: 'jp-corporate-number',
      name: 'Japan Corporate Number',
      description:
        'Context-labeled 13-digit Japan Corporate Number or Invoice Registration Number (T + 13 digits) validated via NTA mod-9 checksum.',
      risk: 'high',
      category: 'identity',
      pattern:
        /["']?(?:法人番号|インボイス(?:登録番号)?|登録番号|\bcorporate[_ -]?number\b)(?:["']?[ \t\u3000]*[:=：][ \t\u3000]*|[ \t\u3000]+)["']?([Tt]?\d(?:[- ]?\d){12})(?![\dA-Za-z_]|-\d)["']?/gi,
      placeholder: 'JP_CORPORATE_NUMBER',
      priority: 55,
      validate: (_value, _input, match) => jpCorporateNumberCheck(match?.[1] ?? _value),
      preserve: 'structure',
      examples: ['法人番号: 7123456789012', 'インボイス登録番号：T7123456789012'],
    },
    {
      id: 'jp-mobile-phone',
      name: 'Japan Mobile Phone',
      description: 'Japan 070/080/090 mobile phone number with optional +81 country code.',
      risk: 'medium',
      category: 'identity',
      pattern: /(?<![\dA-Za-z_+-])(?:\+81[- ]?0?|0)(?:70|80|90)[- ]?\d{4}[- ]?\d{4}(?![\dA-Za-z_]|-\d)/g,
      placeholder: 'JP_PHONE',
      priority: 30,
      preserve: 'none',
      examples: ['090-1234-5678', '+81-80-1234-5678'],
    },
  ],
}
