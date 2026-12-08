import type { RulePack } from '@maskrail/core'
import { IBAN_LENGTHS, ibanCheck, ukNinoCheck } from './validators.js'

function buildIbanPattern(): RegExp {
  const byLength = new Map<number, string[]>()
  for (const [country, length] of Object.entries(IBAN_LENGTHS)) {
    const list = byLength.get(length) ?? []
    list.push(country)
    byLength.set(length, list)
  }
  const spacedBranches = [...byLength.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([length, countries]) => {
      const rest = length - 4
      const fullGroups = Math.floor(rest / 4)
      const rem = rest % 4
      const prefix = countries.length === 1 ? countries[0] : `(?:${countries.join('|')})`
      const tail = rem > 0 ? ` [A-Z0-9]{${rem}}` : ''
      return `${prefix}\\d{2}(?: [A-Z0-9]{4}){${fullGroups}}${tail}`
    })
  return new RegExp(`\\b(?:${spacedBranches.join('|')}|[A-Z]{2}\\d{2}[A-Z0-9]{11,30})\\b`, 'g')
}

const ibanPattern = buildIbanPattern()
export const piiEuUkPack: RulePack = {
  id: 'pii-eu-uk',
  name: 'EU & UK PII',
  description: 'European & UK identifiers (checksummed IBAN, UK NINO, and labeled EU VAT numbers).',
  defaultEnabled: true,
  scope: 'regional',
  regions: ['EU', 'UK'],
  locales: ['en-GB', 'en', 'de', 'fr', 'es', 'it', 'nl'],
  examples: ['DE89 3704 0044 0532 0130 00', 'JX 12 34 56 C'],
  rules: [
    {
      id: 'iban',
      name: 'IBAN Bank Account',
      description: 'International Bank Account Number validated via ISO 13616 length and MOD-97 checksum.',
      risk: 'high',
      category: 'identity',
      pattern: ibanPattern,
      placeholder: 'IBAN',
      priority: 50,
      validate: ibanCheck,
      preserve: 'none',
      examples: ['DE89 3704 0044 0532 0130 00', 'GB29NWBK60161331926819'],
    },
    {
      id: 'uk-nino',
      name: 'UK National Insurance Number',
      description: 'UK National Insurance Number validated against HMRC prefix exclusions.',
      risk: 'high',
      category: 'identity',
      pattern: /\b[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z][ ]?\d{2}[ ]?\d{2}[ ]?\d{2}[ ]?[A-D]\b/g,
      placeholder: 'UK_NINO',
      priority: 45,
      validate: ukNinoCheck,
      preserve: 'none',
      examples: ['JX 12 34 56 C'],
    },
    {
      id: 'eu-vat-number',
      name: 'EU VAT Number',
      description: 'Context-labeled European Union VAT identification number.',
      risk: 'medium',
      category: 'identity',
      pattern: /\b(?:vat(?:[_-]?id|[_-]?no|[_-]?number)?|tax[_-]?id)\b\s*[:=]\s*["']?(?:AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK)[A-Z0-9]{8,12}(?![\dA-Za-z_])["']?/gi,
      placeholder: 'EU_VAT_ID',
      priority: 40,
      preserve: 'structure',
      examples: ['vat_id=DE123456789', 'tax_id: "FR12345678901"'],
    },
  ],
}
