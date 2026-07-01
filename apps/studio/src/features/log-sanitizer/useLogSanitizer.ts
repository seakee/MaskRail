import { useMemo, useState } from 'react'
import { redactText, scanText, type Finding } from '@maskrail/core'
import { getRulesFromPacks, rulePacks } from '@maskrail/rules'

export function useLogSanitizer() {
  const defaultPackIds = useMemo(() => rulePacks.filter((pack) => pack.defaultEnabled).map((pack) => pack.id), [])
  const [input, setInputState] = useState('')
  const [enabledPackIds, setEnabledPackIds] = useState(defaultPackIds)
  const [findings, setFindings] = useState<Finding[]>([])
  const [output, setOutput] = useState('')

  const rules = useMemo(() => getRulesFromPacks(enabledPackIds), [enabledPackIds])

  function setInput(value: string) {
    setInputState(value)
    setFindings([])
    setOutput('')
  }

  function scan(nextInput = input) {
    const nextFindings = scanText(nextInput, rules)
    setFindings(nextFindings)
    setOutput('')
    return nextFindings
  }

  function redact(nextFindings = findings) {
    const result = redactText(input, nextFindings)
    setOutput(result.output)
    return result
  }

  function redactForExport() {
    if (output) {
      return redactText(input, findings)
    }

    const nextFindings = findings.length > 0 ? findings : scanText(input, rules)
    if (findings.length === 0 && input) {
      setFindings(nextFindings)
    }
    const result = redactText(input, nextFindings)
    setOutput(result.output)
    return result
  }

  function toggleFinding(id: string, enabled: boolean) {
    setFindings((current) => current.map((finding) => (finding.id === id ? { ...finding, enabled } : finding)))
    setOutput('')
  }

  function togglePack(id: string, enabled: boolean) {
    setEnabledPackIds((current) => {
      const next = enabled ? [...new Set([...current, id])] : current.filter((item) => item !== id)
      const nextRules = getRulesFromPacks(next)
      setFindings(input ? scanText(input, nextRules) : [])
      setOutput('')
      return next
    })
  }

  function clear() {
    setInputState('')
    setFindings([])
    setOutput('')
  }

  return {
    input,
    setInput,
    enabledPackIds,
    findings,
    output,
    scan,
    redact,
    redactForExport,
    toggleFinding,
    togglePack,
    clear,
  }
}
