import { describe, expect, it } from 'vitest'
import { scanText } from '@maskrail/core'
import { getRulesFromPacks, rulePacks } from './index.js'

const awsAccessKeyIdExample = `AKIA${'A'.repeat(16)}`

function cloneRegex(pattern: RegExp) {
  return new RegExp(pattern.source, pattern.flags)
}

describe('rule packs', () => {
  it('has unique pack and rule IDs', () => {
    const packIds = new Set<string>()
    const ruleIds = new Set<string>()

    for (const pack of rulePacks) {
      expect(packIds.has(pack.id)).toBe(false)
      packIds.add(pack.id)

      for (const rule of pack.rules) {
        expect(ruleIds.has(rule.id)).toBe(false)
        ruleIds.add(rule.id)
      }
    }
  })

  it('provides examples for every pack and rule', () => {
    for (const pack of rulePacks) {
      expect(pack.examples.length, `${pack.id} should include pack examples`).toBeGreaterThan(0)

      for (const rule of pack.rules) {
        expect(rule.examples?.length ?? 0, `${rule.id} should include rule examples`).toBeGreaterThan(0)
      }
    }
  })

  it('matches at least one example for every rule pattern', () => {
    for (const pack of rulePacks) {
      for (const rule of pack.rules) {
        const examples = rule.examples ?? []
        const matchesExample = examples.some((example) => cloneRegex(rule.pattern).test(example))
        expect(matchesExample, `${pack.id}/${rule.id} should match at least one example`).toBe(true)
      }
    }
  })

  it('respects disabled rule packs', () => {
    const input = `AWS_ACCESS_KEY_ID=${awsAccessKeyIdExample}`

    expect(scanText(input, getRulesFromPacks(['cloud'])).some((finding) => finding.ruleId === 'aws-access-key-id')).toBe(true)
    expect(scanText(input, getRulesFromPacks(['general'])).some((finding) => finding.ruleId === 'aws-access-key-id')).toBe(false)
  })
})
