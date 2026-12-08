import { describe, expect, it } from 'vitest'
import { redactText, scanText } from '@maskrail/core'
import { getRulesFromPacks, rulePacks } from './index.js'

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
    expect(result.output).not.toContain('a'.repeat(24))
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

  it('fully redacts stripe, slack, quoted npmrc, special-char env, ai-tools, and mongodb+srv secrets without suffix leakage', () => {
    const stripeSecretBody = 'StripeBody9988776655443322'
    const stripeSample = `${['sk', 'live'].join('_')}_${stripeSecretBody}`
    const slackSecretBody = '1234567890-9876543210-SlackBodyXYZ'
    const slackSample = `${['xoxb', slackSecretBody].join('-')}`
    const npmDoubleBody = 'npm_quoted_double_token_99887766'
    const npmSingleBody = 'npm_quoted_single_token_55443322'
    const envSpecialVal = 'part1;part2,part3}part4'
    const mcpTokenVal = 'mcp_live_demo_secret_1234567890'
    const aiSessionVal = 'sess_demo_9988776655443322'
    const mcpEnvVal = 'custom_proxy_secret_value_998877'
    const mongoSrvPass = 'mongoSrvPass_998877'

    const input = [
      `STRIPE_KEY=${stripeSample}`,
      `SLACK_TOKEN=${slackSample}`,
      `//registry.npmjs.org/:_authToken="${npmDoubleBody}"`,
      `//registry.npmjs.org/:_authToken='${npmSingleBody}'`,
      `DB_PASSWORD="${envSpecialVal}"`,
      `MCP_SERVER_TOKEN=${mcpTokenVal}`,
      `claude_session_id=${aiSessionVal}`,
      `"MCP_SERVER_API_KEY": "${mcpEnvVal}"`,
      `MONGO_URI=mongodb+srv://appuser:${mongoSrvPass}@cluster0.example.net/app?retryWrites=true`,
    ].join('\n')
    const result = redactText(input, scan(input))

    expect(result.output).toContain(`${stripeSecretPrefix}[REDACTED_STRIPE_SECRET_KEY_1]`)
    expect(result.output).not.toContain(stripeSecretBody)
    expect(result.output).toContain('xoxb-[REDACTED_SLACK_TOKEN_1]')
    expect(result.output).not.toContain(slackSecretBody)
    expect(result.output).toContain('//registry.npmjs.org/:_authToken="[REDACTED_NPM_AUTH_TOKEN_1]"')
    expect(result.output).not.toContain(npmDoubleBody)
    expect(result.output).toContain("//registry.npmjs.org/:_authToken='[REDACTED_NPM_AUTH_TOKEN_2]'")
    expect(result.output).not.toContain(npmSingleBody)
    expect(result.output).toContain('DB_PASSWORD="[REDACTED_ENV_SECRET_1]"')
    expect(result.output).not.toContain('part1')
    expect(result.output).not.toContain('part2')
    expect(result.output).not.toContain('part3')
    expect(result.output).not.toContain('part4')
    expect(result.output).toContain('MCP_SERVER_TOKEN=[REDACTED_MCP_TOKEN_1]')
    expect(result.output).not.toContain(mcpTokenVal)
    expect(result.output).toContain('claude_session_id=[REDACTED_AI_TOOL_SESSION_ID_1]')
    expect(result.output).not.toContain(aiSessionVal)
    expect(result.output).toContain('"MCP_SERVER_API_KEY": "[REDACTED_MCP_ENV_SECRET_1]"')
    expect(result.output).not.toContain(mcpEnvVal)
    expect(result.output).toContain('MONGO_URI=[REDACTED_DATABASE_URL_1]')
    expect(result.output).not.toContain(mongoSrvPass)
  })

  it('handles quoted #/space env values, base64 npmrc tokens, and fail-closed container priority overlaps', () => {
    const npmBase64 = 'npm_live_token_99887766+base64=='
    const jwtInner = [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiJkYl91c2VyIn0',
      'InnerJwtSignatureValue99887766',
    ].join('.')
    const pemHeader = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ')
    const pemFooter = ['-----END', 'PRIVATE', 'KEY-----'].join(' ')
    const input = [
      'DB_PASSWORD="s3cr3t#hashValue99"',
      'APP_PASSWORD="correct horse battery staple"',
      `//registry.npmjs.org/:_authToken="${npmBase64}"`,
      'Cookie: session_id=synthetic_session_99441122; JSESSIONID=LiveProdJavaSession99887766; _gh_sess=SecretGithubCookieVal1234',
      'Set-Cookie: session_id=set_cookie_session_11223344; HttpOnly; Secure',
      `DATABASE_URL=postgres://app_writer:RealDbPass99@10.24.18.10:5432/orders?token=${jwtInner}`,
      'apiVersion: v1',
      'kind: Secret',
      'metadata:',
      '  name: mixed-secret',
      'stringData:',
      '  WEBHOOK_SIGNING_SECRET: my_plaintext_k8s_secret_value_999',
      '  tls.key: |',
      `    ${pemHeader}`,
      '    MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC0',
      `    ${pemFooter}`,
    ].join('\n')

    const result = redactText(input, scan(input))
    expect(result.output).toContain('DB_PASSWORD="[REDACTED_ENV_SECRET_1]"')
    expect(result.output).not.toContain('hashValue99')
    expect(result.output).toContain('APP_PASSWORD="[REDACTED_ENV_SECRET_2]"')
    expect(result.output).not.toContain('battery staple')
    expect(result.output).toContain('//registry.npmjs.org/:_authToken="[REDACTED_NPM_AUTH_TOKEN_1]"')
    expect(result.output).not.toContain(npmBase64)
    expect(result.output).toContain('Cookie: [REDACTED_COOKIE_1]')
    expect(result.output).toContain('Set-Cookie: [REDACTED_COOKIE_2]')
    expect(result.output).not.toContain('LiveProdJavaSession99887766')
    expect(result.output).not.toContain('SecretGithubCookieVal1234')
    expect(result.output).not.toContain('set_cookie_session_11223344')
    expect(result.output).toContain('DATABASE_URL=[REDACTED_DATABASE_URL_1]')
    expect(result.output).not.toContain('RealDbPass99')
    expect(result.output).not.toContain('InnerJwtSignatureValue99887766')
    expect(result.output).toContain('[REDACTED_KUBERNETES_SECRET_1]')
    expect(result.output).not.toContain('my_plaintext_k8s_secret_value_999')
    expect(result.output).not.toContain('MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC0')
  })

  it('ensures every built-in rule example is redacted and leaves no unmasked exact match behind', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    for (const rule of allRules) {
      for (const sample of rule.examples ?? []) {
        const findings = scanText(sample, [rule])
        expect(findings.length, `rule ${rule.id} should match its own example`).toBeGreaterThan(0)
        const { output } = redactText(sample, findings)
        expect(output, `rule ${rule.id} must transform its example`).not.toBe(sample)
        for (const finding of findings) {
          expect(
            output,
            `rule ${rule.id} left original matched text "${finding.value}" in output`,
          ).not.toContain(finding.value)
        }
      }
    }
  })
})
