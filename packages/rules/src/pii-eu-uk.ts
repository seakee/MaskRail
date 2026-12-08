import type { RulePack } from '@maskrail/core'
import {
  IBAN_LENGTHS,
  deSteuerIdCheck,
  esDniNieCheck,
  frNirCheck,
  ibanCheck,
  ukNinoCheck,
} from './validators.js'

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
  description:
    'European & UK identifiers (checksummed IBAN, UK NINO, EU VAT, German Steuer-ID, French NIR, and Spanish DNI/NIE).',
  defaultEnabled: true,
  scope: 'regional',
  regions: ['EU', 'UK'],
  locales: ['en-GB', 'en', 'de', 'fr', 'es', 'it', 'nl', 'pt'],
  examples: ['DE89 3704 0044 0532 0130 00', 'JX 12 34 56 C', 'Steuer-ID: 86 095 742 719'],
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
      pattern:
        /["']?\b(?:vat(?:[_-]?id|[_-]?no|[_-]?number)?|tax[_-]?id)\b["']?[ \t]*[:=：][ \t]*["']?(?:AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK)[A-Z0-9]{8,12}(?![\dA-Za-z_])["']?/gi,
      placeholder: 'EU_VAT_ID',
      priority: 40,
      preserve: 'structure',
      examples: ['vat_id=DE123456789', 'tax_id: "FR12345678901"'],
    },
    {
      id: 'de-steuer-id',
      name: 'German Steuer-ID',
      description:
        'Context-labeled 11-digit German tax identification number (Steuerliche Identifikationsnummer) validated via ISO 7064 MOD 11,10 and BZSt frequency rules.',
      risk: 'high',
      category: 'identity',
      pattern:
        /["']?\b(?:Steuer(?:liche)?[- ]?(?:Identifikationsnummer|ID|IdNr)|Identifikationsnummer|IdNr|tax[_ -]?id)\b(?:["']?[ \t]*[:=：][ \t]*|[ \t]+)["']?(\d(?:[- ]?\d){10})(?![\dA-Za-z_]|-\d)["']?/gi,
      placeholder: 'DE_STEUER_ID',
      priority: 55,
      validate: (_value, _input, match) => deSteuerIdCheck(match?.[1] ?? _value),
      preserve: 'structure',
      examples: ['Steuer-ID: 86 095 742 719', 'IdNr=12345671813'],
    },
    {
      id: 'fr-nir',
      name: 'French NIR (Social Security Number)',
      description:
        'French 15-character INSEE Social Security Number (including Corsica 2A/2B) validated via MOD-97 key.',
      risk: 'high',
      category: 'identity',
      pattern:
        /(?<![\dA-Za-z_+-])[12][ -]?\d{2}[ -]?(?:0[1-9]|1[0-2]|20|[3-9]\d)[ -]?(?:\d{2}|2[AB])[ -]?\d{3}[ -]?\d{3}[ -]?\d{2}(?![\dA-Za-z_]|-\d)/g,
      placeholder: 'FR_NIR',
      priority: 55,
      validate: frNirCheck,
      preserve: 'none',
      examples: ['1 85 05 78 006 084 91', '1 85 05 2A 006 084 35'],
    },
    {
      id: 'es-dni-nie',
      name: 'Spanish DNI / NIE',
      description: 'Uppercase Spanish DNI or NIE validated via official MOD-23 control letter.',
      risk: 'high',
      category: 'identity',
      pattern: /\b(?:[XYZ]-?\d{7}|\d{8})-?[A-Z]\b/g,
      placeholder: 'ES_DNI_NIE',
      priority: 55,
      validate: esDniNieCheck,
      preserve: 'none',
      examples: ['12345678Z', 'X1234567L'],
    },
  ],
}
