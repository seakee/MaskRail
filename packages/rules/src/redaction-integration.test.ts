import { describe, expect, it } from 'vitest'
import { redactText, scanText } from '@maskrail/core'
import { getRulesFromPacks } from './index.js'

const rules = getRulesFromPacks()
const openAiApiKeyExample = `sk-proj-${'a'.repeat(24)}`
const awsAccessKeyIdExample = `AKIA${'A'.repeat(16)}`
const awsSecretAccessKeyValue = 'A'.repeat(40)
const stripeSecretExample = ['sk', 'live', 'a'.repeat(24)].join('_')
const stripeSecretPrefix = `${['sk', 'live'].join('_')}_`

function scan(input: string) {
  return scanText(input, rules)
}

describe('rule pack redaction integration', () => {
  it('detects representative built-in credential and identity rules', () => {
    const input = [
      `OPENAI_API_KEY=${openAiApiKeyExample}`,
      'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890',
      'Cookie: session=abc123; refresh=def456',
      'Contact user@example.com from 192.168.1.23',
      `AWS_ACCESS_KEY_ID=${awsAccessKeyIdExample}`,
      `AWS_SECRET_ACCESS_KEY=${awsSecretAccessKeyValue}`,
      `stripe key ${stripeSecretExample}`,
      'phone 13800138000 id 11010119900307451X',
    ].join('\n')

    const findings = scan(input)
    const ruleIds = new Set(findings.map((finding) => finding.ruleId))

    expect(ruleIds).toContain('openai-api-key')
    expect(ruleIds).toContain('authorization-header')
    expect(ruleIds).toContain('cookie-header')
    expect(ruleIds).toContain('email')
    expect(ruleIds).toContain('private-ipv4')
    expect(ruleIds).toContain('aws-access-key-id')
    expect(ruleIds).toContain('aws-secret-access-key')
    expect(ruleIds).toContain('stripe-secret-key')
    expect(ruleIds).toContain('china-mobile-phone')
    expect(ruleIds).toContain('china-id-card')
  })

  it('applies rule-specific replacements from the rules package', () => {
    const input = [
      'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890',
      `AWS_SECRET_ACCESS_KEY=${awsSecretAccessKeyValue}`,
      `stripe=${stripeSecretExample}`,
      'Contact user@example.com',
    ].join('\n')
    const result = redactText(input, scan(input))

    expect(result.output).toContain('Authorization: [REDACTED_AUTHORIZATION_1]')
    expect(result.output).toContain('AWS_SECRET_ACCESS_KEY=[REDACTED_AWS_SECRET_ACCESS_KEY_1]')
    expect(result.output).toContain(`${stripeSecretPrefix}[REDACTED_STRIPE_SECRET_KEY_1]`)
    expect(result.output).toContain('u***@example.com')
    expect(result.output).not.toContain('abcdefghijklmnop.qrstuvwxyz.1234567890')
    expect(result.output).not.toContain(awsSecretAccessKeyValue)
  })

  it('detects common AWS and S3 secret access key labels', () => {
    const aliases = [
      `AWS_SECRET_ACCESS_KEY=${awsSecretAccessKeyValue}`,
      `AWS Secret Access Key: ${awsSecretAccessKeyValue}`,
      `S3 Secret Key: ${awsSecretAccessKeyValue}`,
    ]

    for (const input of aliases) {
      const findings = scan(input)
      const result = redactText(input, findings)

      expect(findings.some((finding) => finding.ruleId === 'aws-secret-access-key')).toBe(true)
      expect(result.output).not.toContain(awsSecretAccessKeyValue)
    }
  })

  it('uses stable placeholders for repeated values', () => {
    const input = `token ${openAiApiKeyExample} again ${openAiApiKeyExample}`
    const findings = scan(input).filter((finding) => finding.ruleId === 'openai-api-key')

    expect(findings).toHaveLength(2)
    expect(findings[0]?.replacement).toBe(findings[1]?.replacement)
  })

  it('resolves overlapping findings without broken replacement order', () => {
    const input = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature999'
    const result = redactText(input, scan(input))

    expect(result.output).toBe('Authorization: [REDACTED_AUTHORIZATION_1]')
  })

  it('detects only Luhn-valid payment cards', () => {
    const findings = scan('card 4242 4242 4242 4242 invalid 4242 4242 4242 4241')
    const cardFindings = findings.filter((finding) => finding.ruleId === 'payment-card-number')

    expect(cardFindings).toHaveLength(1)
    expect(cardFindings[0]?.replacement).toBe('[REDACTED_CARD_1_LAST4_4242]')
  })
})
