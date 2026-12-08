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
      'phone 13800138000 id 110101199003074514',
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

  it('redacts expanded AI, Cloud, Dev/SaaS, webhook, and regional PII rules with zero raw suffix leakage', () => {
    const hf = ['hf', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ12345678'].join('_')
    const groq = ['gsk', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcdefABCDEF1234'].join('_')
    const pplx = ['pplx', 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6'].join('-')
    const r8 = ['r8', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd'].join('_')
    const xai = ['xai', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcdefABCDEF1234567890'].join('-')
    const aliId = ['LTAI', '5t7g8h9j0k1l2m3n4o5p'].join('')
    const aliSec = 'AliSecretValue1234567890abcdef'
    const tcId = ['AKID', 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6'].join('')
    const tcKey = 'TencentSecretKey1234567890abcdef'
    const sb = ['sbp', '0123456789abcdef0123456789abcdef01234567'].join('_')
    const vcl = ['vercel', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ1234'].join('_')
    const doTok = ['dop', 'v1', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'].join('_')
    const hvs = ['hvs', 'CAESIO1234567890abcdefghij'].join('.')
    const dp = ['dp', 'st', 'prod', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcdef'].join('.')
    const gl = ['glpat', 'aBcDeFgHiJkLmNoPqRsT'].join('-')
    const npmTok = ['npm', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789'].join('_')
    const pypi = ['pypi', 'AgEIcHlwaS5vcmcCJD1234567890abcdefghijklmnopqrstuvwxyz1234567890'].join('-')
    const lin = ['lin', 'api', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd'].join('_')
    const dd = '0123456789abcdef0123456789abcdef'
    const sg = ['SG', 'aBcDeFgHiJkLmNoPqRsTuV', '0123456789abcdefghijklmnopqrstuvwxyzABCDEFG'].join('.')
    const resend = ['re', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ123456'].join('_')
    const twSid = ['AC', '0123456789abcdef0123456789abcdef'].join('')
    const twAuth = 'fedcba9876543210fedcba9876543210'
    const shp = ['shpat', '0123456789abcdef0123456789abcdef'].join('_')
    const whsec = ['whsec', '0123456789abcdef0123456789abcdef'].join('_')
    const ding = ['https://oapi.dingtalk.com', 'robot', 'send?access_token=0123456789abcdef0123456789abcdef'].join('/')

    const sample = [
      `HF_TOKEN=${hf}`,
      `GROQ=${groq}`,
      `PPLX=${pplx}`,
      `R8=${r8}`,
      `XAI=${xai}`,
      `ALIBABA_CLOUD_ACCESS_KEY_ID=${aliId}`,
      `ALIBABA_CLOUD_ACCESS_KEY_SECRET=${aliSec}`,
      `TENCENTCLOUD_SECRET_ID=${tcId}`,
      `TENCENTCLOUD_SECRET_KEY=${tcKey}`,
      `SUPABASE=${sb}`,
      `VERCEL_TOKEN=${vcl}`,
      `DO_TOKEN=${doTok}`,
      `VAULT_TOKEN=${hvs}`,
      `DOPPLER=${dp}`,
      `GITLAB=${gl}`,
      `NPM=${npmTok}`,
      `PYPI=${pypi}`,
      `LINEAR=${lin}`,
      `DD_API_KEY=${dd}`,
      `SENDGRID=${sg}`,
      `RESEND_API_KEY=${resend}`,
      `TWILIO_ACCOUNT_SID=${twSid}`,
      `TWILIO_AUTH_TOKEN=${twAuth}`,
      `SHOPIFY=${shp}`,
      `STRIPE_WH=${whsec}`,
      `DING=${ding}`,
      'CN_USCC=91350100M000100Y43',
      'passport_no=E12345678',
      'US_SSN=123-45-6789',
      'US_PHONE=+1 (415) 555-0199',
      'IBAN=DE89 3704 0044 0532 0130 00',
      'UK_NINO=JX 12 34 56 C',
      'vat_id=DE123456789',
    ].join('\n')

    const findings = scan(sample)
    const ids = new Set(findings.map((f) => f.ruleId))
    for (const expectedId of [
      'huggingface-token',
      'groq-api-key',
      'perplexity-api-key',
      'replicate-api-token',
      'xai-api-key',
      'alibaba-cloud-access-key-id',
      'alibaba-cloud-access-key-secret',
      'tencent-cloud-secret-id',
      'tencent-cloud-secret-key',
      'supabase-token',
      'vercel-token',
      'digitalocean-token',
      'hashicorp-vault-token',
      'doppler-token',
      'gitlab-token',
      'npm-access-token',
      'pypi-api-token',
      'linear-api-key',
      'datadog-api-key',
      'sendgrid-api-key',
      'resend-api-key',
      'twilio-account-sid',
      'twilio-auth-token',
      'shopify-token',
      'stripe-webhook-secret',
      'dingtalk-webhook',
      'china-uscc',
      'china-passport',
      'us-ssn',
      'us-phone',
      'iban',
      'uk-nino',
      'eu-vat-number',
    ]) {
      expect(ids, `missing expected finding for ${expectedId}`).toContain(expectedId)
    }

    const { output } = redactText(sample, findings)
    for (const rawSecret of [
      hf,
      groq,
      pplx,
      r8,
      xai,
      aliId,
      aliSec,
      tcId,
      tcKey,
      sb,
      vcl,
      doTok,
      hvs,
      dp,
      gl,
      npmTok,
      pypi,
      lin,
      dd,
      sg,
      resend,
      twSid,
      twAuth,
      shp,
      whsec,
      '0123456789abcdef0123456789abcdef',
      '91350100M000100Y43',
      '123-45-6789',
      'DE89 3704 0044 0532 0130 00',
      'JX 12 34 56 C',
      'DE123456789',
    ]) {
      expect(output).not.toContain(rawSecret)
    }
    // Key/label preservation checks
    expect(output).toContain('ALIBABA_CLOUD_ACCESS_KEY_SECRET=[REDACTED_ALIBABA_ACCESS_KEY_SECRET_')
    expect(output).toContain('TENCENTCLOUD_SECRET_KEY=[REDACTED_TENCENT_SECRET_KEY_')
    expect(output).toContain('DD_API_KEY=[REDACTED_DATADOG_KEY_')
    expect(output).toContain('TWILIO_AUTH_TOKEN=[REDACTED_TWILIO_AUTH_TOKEN_')
    expect(output).toContain('DING=[REDACTED_DINGTALK_WEBHOOK_')
  })

  it('rejects false positives for checksum-validated PII and snake_case identifiers', () => {
    const safe = [
      'invalid_cn_id=11010119900307451X',
      'invalid_uscc=91350100M000100Y44',
      'invalid_iban=DE89 3704 0044 0532 0130 01',
      'invalid_ssn=000-12-3456 666-12-3456 900-12-3456',
      'invalid_nino=GB 12 34 56 A',
      'symbol=re_initialized_connection_pool_worker',
      'passport_like=E12345678',
    ].join('\n')

    const findings = scan(safe)
    const ids = findings.map((f) => f.ruleId)
    expect(ids).not.toContain('china-id-card')
    expect(ids).not.toContain('china-uscc')
    expect(ids).not.toContain('iban')
    expect(ids).not.toContain('us-ssn')
    expect(ids).not.toContain('uk-nino')
    expect(ids).not.toContain('resend-api-key')
    expect(ids).not.toContain('china-passport')
  })

  it('handles spaced IBANs followed by currency/status tokens, fail-closed container priority, and modern provider/CN formats', () => {
    const resendUnderscore = ['re', '12345678', 'AbCdEfGhIjKlMnOpQrStUvWx'].join('_')
    const gitlabRoutable = ['glpat', 'aBcDeFgHiJkLmNoPqRsT.01.10abcdefg'].join('-')
    const aliShort = ['LTAI', '5t7g8h9j0k1l'].join('')
    const npmrcMixed = `//registry.npmjs.org/:_authToken="${['npm', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789'].join('_')}+base64SecretTail=="`
    const ddLong = `DD_API_KEY="${'a'.repeat(32)}EXTRA_SECRET_TAIL"`
    const twMixed = `TWILIO_AUTH_TOKEN="${'a'.repeat(24)}_EXTRA_SECRET_TAIL"`

    const text = [
      'Payout AT61 1904 3002 3457 3201 EUR',
      'Payout AT611904300234573201 200',
      'Payout ES91 2100 0418 4502 0005 1332 OK',
      'Payout BE68 5390 0754 7034 PAID',
      'Payout PL61 1090 1014 0000 0712 1981 2874 USD',
      `new Resend("${resendUnderscore}")`,
      `GITLAB=${gitlabRoutable}`,
      `ALI=${aliShort}`,
      npmrcMixed,
      ddLong,
      twMixed,
      'passport_no="EA1234567"',
      'passport_no="E123456789"',
      'tw_resident=830000199001010012',
      'build_id=id_123-45-6789',
    ].join('\n')

    const findings = scan(text)
    const { output } = redactText(text, findings)

    // All 5 European IBANs followed by EUR/200/OK/PAID/USD must be redacted while preserving trailing tokens
    expect(output).toContain('Payout [REDACTED_IBAN_')
    expect(output).toContain(' EUR')
    expect(output).toContain(' PAID')
    expect(output).toContain(' USD')
    expect(output).not.toContain('AT61 1904 3002 3457 3201')
    expect(output).not.toContain('AT611904300234573201')
    expect(output).not.toContain('ES91 2100 0418 4502 0005 1332')
    expect(output).not.toContain('BE68 5390 0754 7034')
    expect(output).not.toContain('PL61 1090 1014 0000 0712 1981 2874')

    // Resend underscore key, GitLab routable token, 16-char Alibaba key, modern CN e-passport
    expect(output).not.toContain(resendUnderscore)
    expect(output).not.toContain('10abcdefg')
    expect(output).not.toContain(aliShort)
    expect(output).not.toContain('EA1234567')

    // Fail-closed containers: zero trailing secret leakage
    expect(output).not.toContain('base64SecretTail')
    expect(output).not.toContain('EXTRA_SECRET_TAIL')
    // Invalid 9-digit passport must not truncate quote; id_123-45-6789 must not trigger us-ssn; Taiwan 83 resident ID must redact
    expect(output).not.toContain('830000199001010012')
    expect(output).toContain('passport_no="E123456789"')
    expect(output).toContain('build_id=id_123-45-6789')
  })
})
