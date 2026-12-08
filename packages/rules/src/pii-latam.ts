import type { RulePack } from '@maskrail/core'
import { brCnpjCheck, brCpfCheck } from './validators.js'

export const piiLatamPack: RulePack = {
  id: 'pii-latam',
  name: 'Brazil & LATAM PII',
  description: 'Brazil personal and corporate tax identifiers (checksummed CPF and numeric/2026 alphanumeric CNPJ).',
  defaultEnabled: false,
  scope: 'regional',
  regions: ['BR'],
  locales: ['pt-br'],
  examples: ['529.982.247-25', '11.222.333/0001-81', '12.ABC.345/01DE-35'],
  rules: [
    {
      id: 'br-cpf',
      name: 'Brazil CPF',
      description: 'Brazil individual taxpayer registry number (formatted or labeled) validated via dual mod-11 check digits.',
      risk: 'high',
      category: 'identity',
      pattern:
        /(?:["']?\bcpf\b(?:["']?[ \t]*[:=：][ \t]*|[ \t]+)["']?(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?![\dA-Za-z_]|-\d)["']?|(?<![\dA-Za-z_+-])(\d{3}\.\d{3}\.\d{3}-\d{2})(?![\dA-Za-z_]|-\d))/gi,
      placeholder: 'BR_CPF',
      priority: 55,
      validate: (_value, _input, match) => brCpfCheck(match?.[1] ?? match?.[2] ?? _value),
      preserve: 'structure',
      examples: ['529.982.247-25', 'cpf=52998224725'],
    },
    {
      id: 'br-cnpj',
      name: 'Brazil CNPJ',
      description:
        'Brazil legal entity tax registry number (formatted or labeled, including 2026 alphanumeric format) validated via dual mod-11 check digits.',
      risk: 'high',
      category: 'identity',
      pattern:
        /(?:["']?\bcnpj\b(?:["']?[ \t]*[:=：][ \t]*|[ \t]+)["']?([A-Za-z0-9]{2}\.?[A-Za-z0-9]{3}\.?[A-Za-z0-9]{3}\/?[A-Za-z0-9]{4}-?\d{2})(?![\dA-Za-z_]|-\d)["']?|(?<![\dA-Za-z_+-])([A-Z0-9]{2}\.[A-Z0-9]{3}\.[A-Z0-9]{3}\/[A-Z0-9]{4}-\d{2})(?![\dA-Za-z_]|-\d))/gi,
      placeholder: 'BR_CNPJ',
      priority: 55,
      validate: (_value, _input, match) => brCnpjCheck(match?.[1] ?? match?.[2] ?? _value),
      preserve: 'structure',
      examples: ['11.222.333/0001-81', '12.ABC.345/01DE-35', 'cnpj=11222333000181'],
    },
  ],
}
