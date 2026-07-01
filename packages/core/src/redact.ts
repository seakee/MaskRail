import { riskWeight } from './risk.js'
import type { Finding } from './types.js'

function rangesOverlap(left: Pick<Finding, 'start' | 'end'>, right: Pick<Finding, 'start' | 'end'>) {
  return left.start < right.end && right.start < left.end
}

function resolveEnabledFindings(findings: Finding[]) {
  const byPriority = findings
    .filter((finding) => finding.enabled)
    .sort((left, right) => {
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

  const accepted: Finding[] = []
  for (const finding of byPriority) {
    if (!accepted.some((item) => rangesOverlap(finding, item))) {
      accepted.push(finding)
    }
  }
  return accepted.sort((left, right) => left.start - right.start)
}

export function redactText(input: string, findings: Finding[]) {
  const appliedFindings = resolveEnabledFindings(findings)
  let output = input

  for (const finding of [...appliedFindings].sort((left, right) => right.start - left.start)) {
    output = `${output.slice(0, finding.start)}${finding.replacement}${output.slice(finding.end)}`
  }

  return {
    output,
    appliedFindings,
  }
}
