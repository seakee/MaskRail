import { maskValue } from './mask.js'
import { buildReplacement } from './placeholders.js'
import { riskWeight } from './risk.js'
import type { Finding, RedactionRule } from './types.js'

export type ScanCandidate = Omit<Finding, 'id' | 'replacement' | 'maskedPreview' | 'enabled'>

export type ScanTextOptions = {
  filter?: (candidate: ScanCandidate) => boolean
}

type Candidate = ScanCandidate & {
  rule: RedactionRule
}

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
    let active: Candidate | null = candidate
    while (active) {
      const overlapping = accepted.find((item) => rangesOverlap(active!, item))
      if (!overlapping) {
        accepted.push(active)
        break
      }
      if (!active.rule.narrowOnOverlap) {
        break
      }
      const narrowed = active.rule.narrowOnOverlap(
        { start: active.start, end: active.end, value: active.value },
        { start: overlapping.start, end: overlapping.end, value: overlapping.value },
      )
      if (
        !narrowed ||
        narrowed.start < active.start ||
        narrowed.end > active.end ||
        narrowed.start >= narrowed.end ||
        narrowed.end - narrowed.start >= active.end - active.start ||
        narrowed.value.length !== narrowed.end - narrowed.start
      ) {
        break
      }
      active = {
        ...active,
        start: narrowed.start,
        end: narrowed.end,
        value: narrowed.value,
      }
    }
  }

  return accepted.sort((left, right) => left.start - right.start || left.end - right.end)
}

export function scanText(input: string, rules: RedactionRule[], options?: ScanTextOptions): Finding[] {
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
        rule,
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
  const kept = options?.filter
    ? accepted.filter((candidate) => {
        const { rule: _rule, ...view } = candidate
        return options.filter!(view)
      })
    : accepted
  const counters = new Map<string, number>()
  const replacementsByRule = new Map<RedactionRule, Map<string, string>>()

  return kept.map((candidate, index) => {
    const { rule, ...findingFields } = candidate
    let ruleReplacements = replacementsByRule.get(rule)
    if (!ruleReplacements) {
      ruleReplacements = new Map<string, string>()
      replacementsByRule.set(rule, ruleReplacements)
    }

    let replacement = ruleReplacements.get(findingFields.value)
    if (!replacement) {
      const next = (counters.get(rule.placeholder) ?? 0) + 1
      counters.set(rule.placeholder, next)
      replacement = buildReplacement(rule, findingFields.value, next)
      ruleReplacements.set(findingFields.value, replacement)
    }

    return {
      ...findingFields,
      id: `finding-${index + 1}`,
      maskedPreview: maskValue(findingFields.value),
      replacement,
      enabled: true,
    }
  })
}
