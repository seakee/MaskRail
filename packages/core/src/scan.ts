import { maskValue } from './mask.js'
import { buildReplacement } from './placeholders.js'
import { riskWeight } from './risk.js'
import type { Finding, RedactionRule } from './types.js'

type Candidate = Omit<Finding, 'id' | 'replacement' | 'maskedPreview' | 'enabled'>

function cloneGlobal(pattern: RegExp) {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  return new RegExp(pattern.source, flags)
}

function rangesOverlap(left: Pick<Finding, 'start' | 'end'>, right: Pick<Finding, 'start' | 'end'>) {
  return left.start < right.end && right.start < left.end
}

function resolveOverlaps(candidates: Candidate[]) {
  const byPriority = [...candidates].sort((left, right) => {
    const riskDelta = riskWeight[right.risk] - riskWeight[left.risk]
    if (riskDelta !== 0) {
      return riskDelta
    }
    const priorityDelta = (right.priority ?? 0) - (left.priority ?? 0)
    if (priorityDelta !== 0) {
      return priorityDelta
    }
    const lengthDelta = right.end - right.start - (left.end - left.start)
    if (lengthDelta !== 0) {
      return lengthDelta
    }
    return left.start - right.start
  })

  const accepted: Candidate[] = []
  for (const candidate of byPriority) {
    if (!accepted.some((item) => rangesOverlap(candidate, item))) {
      accepted.push(candidate)
    }
  }

  return accepted.sort((left, right) => left.start - right.start || left.end - right.end)
}

export function scanText(input: string, rules: RedactionRule[]): Finding[] {
  if (!input) {
    return []
  }

  const candidates: Candidate[] = []

  for (const rule of rules) {
    const pattern = cloneGlobal(rule.pattern)
    let match: RegExpExecArray | null
    while ((match = pattern.exec(input)) !== null) {
      const value = match[0]
      if (!value) {
        pattern.lastIndex += 1
        continue
      }
      if (rule.validate && !rule.validate(value, input, match)) {
        continue
      }

      candidates.push({
        ruleId: rule.id,
        ruleName: rule.name,
        category: rule.category,
        risk: rule.risk,
        start: match.index,
        end: match.index + value.length,
        value,
        priority: rule.priority,
      })
    }
  }

  const accepted = resolveOverlaps(candidates)
  const counters = new Map<string, number>()
  const replacements = new Map<string, string>()

  return accepted.map((candidate, index) => {
    const rule = rules.find((item) => item.id === candidate.ruleId)
    if (!rule) {
      throw new Error(`Missing rule for finding ${candidate.ruleId}`)
    }

    const placeholderKey = `${rule.placeholder}:${candidate.value}`
    let replacement = replacements.get(placeholderKey)
    if (!replacement) {
      const next = (counters.get(rule.placeholder) ?? 0) + 1
      counters.set(rule.placeholder, next)
      replacement = buildReplacement(rule, candidate.value, next)
      replacements.set(placeholderKey, replacement)
    }

    return {
      ...candidate,
      id: `finding-${index + 1}`,
      maskedPreview: maskValue(candidate.value),
      replacement,
      enabled: true,
    }
  })
}
