import type { RedactionRule } from './types.js'

export function buildReplacement(rule: RedactionRule, value: string, index: number) {
  const token = `[REDACTED_${rule.placeholder}_${index}]`

  if (rule.replace) {
    return rule.replace(value, index)
  }

  return token
}
