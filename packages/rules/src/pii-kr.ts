import type { RulePack } from '@maskrail/core'
import { krBrnCheck, krRrnCheck } from './validators.js'

export const piiKrPack: RulePack = {
  id: 'pii-kr',
  name: 'South Korea PII',
  description:
    'South Korea personal and business identifiers (Resident/Foreigner Registration Number, Business Registration Number, and mobile phone numbers).',
  defaultEnabled: false,
  scope: 'regional',
  regions: ['KR'],
  locales: ['ko', 'ko-kr'],
  examples: ['900101-1234568', '123-45-67891', '010-2345-6789'],
  rules: [
    {
      id: 'kr-rrn',
      name: 'South Korea Resident / Foreigner Registration Number',
      description:
        'South Korea Resident or Foreigner Registration Number validated for Gregorian birth date (checksummed when unlabeled; post-2020 random numbers supported when labeled).',
      risk: 'high',
      category: 'identity',
      pattern:
        /(?:["']?(주민등록번호|주민번호|외국인등록번호|\brrn\b)(?:["']?[ \t]*[:=：][ \t]*|[ \t]+)["']?(\d{6}[- ]?[1-8]\d{6})(?![\dA-Za-z_]|-\d)["']?|(?<![\dA-Za-z_+-])(\d{6}-[1-8]\d{6})(?![\dA-Za-z_]|-\d))/gi,
      placeholder: 'KR_RRN',
      priority: 55,
      validate: (_value, _input, match) =>
        krRrnCheck(match?.[2] ?? match?.[3] ?? _value, { requireChecksum: !match?.[1] }),
      preserve: 'structure',
      examples: ['900101-1234568', '주민등록번호: 201105-3999999'],
    },
    {
      id: 'kr-brn',
      name: 'South Korea Business Registration Number',
      description:
        'South Korea 10-digit Business Registration Number (hyphenated or labeled) validated via NTS weighted checksum.',
      risk: 'high',
      category: 'identity',
      pattern:
        /(?:["']?(?:사업자등록번호|사업자번호|\bbrn\b)(?:["']?[ \t]*[:=：][ \t]*|[ \t]+)["']?(\d{3}[- ]?\d{2}[- ]?\d{5})(?![\dA-Za-z_]|-\d)["']?|(?<![\dA-Za-z_+-])(\d{3}-\d{2}-\d{5})(?![\dA-Za-z_]|-\d))/gi,
      placeholder: 'KR_BRN',
      priority: 50,
      validate: (_value, _input, match) => krBrnCheck(match?.[1] ?? match?.[2] ?? _value),
      preserve: 'structure',
      examples: ['123-45-67891', '사업자등록번호: 2118612342'],
    },
    {
      id: 'kr-mobile-phone',
      name: 'South Korea Mobile Phone',
      description: 'South Korea 010 mobile phone number with optional +82 country code.',
      risk: 'medium',
      category: 'identity',
      pattern: /(?<![\dA-Za-z_+-])(?:\+82[- ]?0?|0)10[- ]?[2-9]\d{3}[- ]?\d{4}(?![\dA-Za-z_]|-\d)/g,
      placeholder: 'KR_PHONE',
      priority: 30,
      preserve: 'none',
      examples: ['010-2345-6789', '+82-10-2345-6789'],
    },
  ],
}
