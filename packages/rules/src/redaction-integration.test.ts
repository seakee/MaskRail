import { describe, expect, it } from 'vitest'
import { redactText, scanText } from '@maskrail/core'
import { getRulesForLocale, getRulesFromPacks, rulePacks } from './index.js'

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

  it('redacts JP/KR/TW/EU(DE,FR,ES)/BR regional PII and new dev-saas tokens while preserving labels and outranking payment cards', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const pscale = ['pscale', 'tkn', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ012345'].join('_')
    const neon = ['napi', 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6'].join('_')
    const glsa = ['glsa', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6', 'a1b2c3d4'].join('_')
    const pmak = ['PMAK', '0123456789abcdef01234567', '0123456789abcdef0123456789abcdef01'].join('-')

    const sample = [
      `PSCALE=${pscale}`,
      `NEON=${neon}`,
      `GRAFANA=${glsa}`,
      `POSTMAN=${pmak}`,
      'マイナンバー: 1234-5678-9018',
      '法人番号: 9888888888038', // Luhn-valid 13-digit JP Corporate Number
      'インボイス登録番号：T7123456789012',
      'jp_phone=+81-90-1234-5678',
      'kr_rrn_luhn=900101-1234589', // Luhn-valid 13-digit KR RRN
      '주민등록번호: 201105-3999999', // Post-Oct-2020 random RRN (labeled)
      '사업자등록번호: 2118612342',
      'kr_brn=123-45-67891',
      'kr_phone=010-2345-6789',
      'tw_id=A123456789',
      'tw_arc=AC01234567',
      '統一編號: 24536806',
      'tw_phone=+886-912-345-678',
      'Steuer-ID: 86 095 742 719',
      'fr_nir_luhn=185057800105279', // Luhn-valid 15-digit FR NIR
      'fr_nir_2a=1 85 05 2A 006 084 35',
      'es_dni=12345678Z',
      'es_nie=X1234567L',
      'br_cpf=529.982.247-25',
      'CPF: 52998224725',
      'br_cnpj_alpha=12.ABC.345/01DE-35',
      'CNPJ: 11222333003520', // Luhn-valid 14-digit BR CNPJ
      'uscc=911101081000002200', // Luhn-valid 18-digit numeric CN USCC
    ].join('\n')
    const findings = scanText(sample, allRules)
    const ids = new Set(findings.map((f) => f.ruleId))

    for (const expectedId of [
      'planetscale-token',
      'neon-api-key',
      'grafana-service-account-token',
      'postman-api-key',
      'jp-my-number',
      'jp-corporate-number',
      'jp-mobile-phone',
      'kr-rrn',
      'kr-brn',
      'kr-mobile-phone',
      'tw-national-id',
      'tw-ubn',
      'tw-mobile-phone',
      'de-steuer-id',
      'fr-nir',
      'es-dni-nie',
      'br-cpf',
      'br-cnpj',
      'china-uscc',
    ]) {
    }

    // None of the Luhn-valid national/org IDs may be stolen by payment-card-number
    expect(ids).not.toContain('payment-card-number')

    const { output } = redactText(sample, findings)
    expect(output).not.toContain('LAST4_')
    expect(output).toContain('マイナンバー: [REDACTED_JP_MY_NUMBER_1]')
    expect(output).toContain('法人番号: [REDACTED_JP_CORPORATE_NUMBER_1]')
    expect(output).toContain('インボイス登録番号：[REDACTED_JP_CORPORATE_NUMBER_2]')
    expect(output).toContain('주민등록번호: [REDACTED_KR_RRN_2]')
    expect(output).toContain('사업자등록번호: [REDACTED_KR_BRN_1]')
    expect(output).toContain('統一編號: [REDACTED_TW_UBN_1]')
    expect(output).toContain('Steuer-ID: [REDACTED_DE_STEUER_ID_1]')
    expect(output).toContain('CPF: [REDACTED_BR_CPF_2]')
    expect(output).toContain('CNPJ: [REDACTED_BR_CNPJ_2]')

    for (const raw of [
      pscale,
      neon,
      glsa,
      pmak,
      '1234-5678-9018',
      '9888888888038',
      '7123456789012',
      '900101-1234589',
      '201105-3999999',
      '2118612342',
      '123-45-67891',
      'A123456789',
      'AC01234567',
      '24536806',
      '86 095 742 719',
      '185057800105279',
      '1 85 05 2A 006 084 35',
      '12345678Z',
      'X1234567L',
      '529.982.247-25',
      '52998224725',
      '12.ABC.345/01DE-35',
      '11222333003520',
      '911101081000002200',
    ]) {
    }
  })

  it('avoids false positives on bare timestamps, account IDs, binary strings, dates, longer phone numbers, and lowercase Git SHAs', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const benign = [
      'aws_account=123456789018', // bare 12-digit (no JP My Number label)
      'timestamp_ms=7123456789012', // bare 13-digit (no JP Corporate Number label)
      'timestamp_s=2118612342', // bare 10-digit (no KR BRN label/hyphens)
      'binary_flag=01010101010', // binary string (not KR 010 mobile)
      'release_date=24536806', // bare 8-digit (no TW UBN label)
      'metric_val=86095742719', // bare 11-digit (no DE Steuer-ID label)
      'commit=90415821e', // lowercase 9-char Git short SHA (not ES DNI)
      'dni_zero=00000000T',
      'nie_zero=X0000000T',
      'bare_cpf=52998224725', // unlabeled bare 11-digit CPF
      'bare_cnpj=11222333000181', // unlabeled bare 14-digit CNPJ
      'unlabeled_post2020=201105-3999999', // fails strict KR RRN checksum when unlabeled
      'long_num=12309012345678',
      'long_num2=090123456789',
      'long_tw=09123456789',
    ].join('\n')

    const findings = scanText(benign, allRules)
    const ids = findings.map((f) => f.ruleId)
    for (const unexpected of [
      'jp-my-number',
      'jp-corporate-number',
      'jp-mobile-phone',
      'kr-rrn',
      'kr-brn',
      'kr-mobile-phone',
      'tw-national-id',
      'tw-ubn',
      'tw-mobile-phone',
      'de-steuer-id',
      'fr-nir',
      'es-dni-nie',
      'br-cpf',
      'br-cnpj',
    ]) {
      expect(ids, `unexpected false positive for ${unexpected}`).not.toContain(unexpected)
    }
  })

  it('enforces pass-2 idempotency across every single rule in all 20 packs using the full rule set', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    expect(rulePacks).toHaveLength(20)

    // 1. Every individual example from every rule across all 20 packs
    for (const rule of allRules) {
      for (const sample of rule.examples ?? []) {
        const pass1 = scanText(sample, allRules)
        expect(pass1.length, `${rule.id} example must produce at least one finding`).toBeGreaterThan(0)
        const first = redactText(sample, pass1)
        const pass2 = scanText(first.output, allRules)
        expect(
          pass2,
          `${rule.id} example "${sample}" failed pass-2 idempotency; output was "${first.output}"`,
        ).toEqual([])
        const second = redactText(first.output, pass2)
        expect(second.output).toBe(first.output)
      }
    }

    // 2. Combined multi-rule stress fixture covering container, partial-mask, and domain unmasking edge cases
    const stressFixture = [
      `OPENAI_API_KEY=${openAiApiKeyExample}`,
      `ANTHROPIC_API_KEY=${['sk', 'ant', 'api03', 'a'.repeat(24)].join('-')}`,
      `STRIPE_KEY="${stripeSecretExample}"`,
      `SLACK_TOKEN=${['xoxb', '1'.repeat(12), 'a'.repeat(16)].join('-')}`,
      `AWS_ACCESS_KEY_ID=${awsAccessKeyIdExample}`,
      `AWS_SECRET_ACCESS_KEY=${awsSecretAccessKeyValue}`,
      'DATABASE_PASSWORD="secret#value with spaces"',
      'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890',
      'Authorization: Basic dXNlcjpzZWNyZXRwYXNzd29yZA==',
      'MY_TOKEN=Bearer abcdefghijklmnop.qrstuvwxyz.1234567890',
      'Cookie: session=abc123; token=secret456',
      'Set-Cookie: sid=xyz789; HttpOnly',
      'https://api.example.com/search?page=2&ref=demo123',
      'CALLBACK_URL=https://hooks.example.org/items?page=1',
      'Contact user@example.com',
      '"client_email": "demo@project.iam.gserviceaccount.com"',
      `//registry.npmjs.org/:_authToken=${['npm', 'abcdefghijklmnopqrstuvwxyz123456'].join('_')}`,
      `//npm.example.com/:_authToken="${['npm', 'abcdefghijklmnopqrstuvwxyz123456'].join('_')}"`,
      'mac_path=/Users/alice/projects/api.example.com/server.ts',
      'linux_path=/home/bob/work/app.ts',
      'win_path=C:\\Users\\carol\\Documents\\config.env',
    ].join('\n')

    const pass1 = scanText(stressFixture, allRules)
    const first = redactText(stressFixture, pass1)
    const pass2 = scanText(first.output, allRules)
    expect(pass2).toEqual([])
    expect(redactText(first.output, pass2).output).toBe(first.output)

    // Ensure masked connection URLs do not trigger domain unmasking while unredacted domains still match
    const domainRule = allRules.find((r) => r.id === 'domain')!
    expect(
      scanText('postgres://[REDACTED_CREDS_1]@db.example.com:5432/app', [domainRule]),
    ).toEqual([])

    const mixedDomain = 'Contact u***@masked.example.com and visit live.example.com'
    const mixedFindings = scanText(mixedDomain, allRules)
    expect(mixedFindings.map((f) => f.value)).toEqual(['live.example.com'])
  })

  it('detects JSON-quoted keys across all 10 context-labeled regional PII rules, outranks payment cards, preserves valid JSON, and stays pass-2 idempotent', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const jsonCases: Array<{ json: string; ruleId: string; rawValue: string }> = [
      { json: '{"corporate_number": "9888888888038"}', ruleId: 'jp-corporate-number', rawValue: '9888888888038' },
      { json: '{"rrn": "9001011234589"}', ruleId: 'kr-rrn', rawValue: '9001011234589' },
      { json: '{"cnpj": "11222333003520"}', ruleId: 'br-cnpj', rawValue: '11222333003520' },
      { json: '{"my_number": "1234-5678-9018"}', ruleId: 'jp-my-number', rawValue: '1234-5678-9018' },
      { json: '{"주민등록번호": "201105-3999999"}', ruleId: 'kr-rrn', rawValue: '201105-3999999' },
      { json: '{"brn": "2118612342"}', ruleId: 'kr-brn', rawValue: '2118612342' },
      { json: '{"統一編號": "24536806"}', ruleId: 'tw-ubn', rawValue: '24536806' },
      { json: '{"Steuer-ID": "86 095 742 719"}', ruleId: 'de-steuer-id', rawValue: '86 095 742 719' },
      { json: '{"cpf": "52998224725"}', ruleId: 'br-cpf', rawValue: '52998224725' },
      { json: '{"vat_id": "DE123456789"}', ruleId: 'eu-vat-number', rawValue: 'DE123456789' },
      { json: '{"passport_no": "E12345678"}', ruleId: 'china-passport', rawValue: 'E12345678' },
    ]

    for (const { json, ruleId, rawValue } of jsonCases) {
      const pass1 = scanText(json, allRules)
      expect(pass1.map((f) => f.ruleId), `expected ${ruleId} on ${json}`).toEqual([ruleId])
      const { output } = redactText(json, pass1)
      expect(output).not.toContain(rawValue)
      expect(output).not.toContain('LAST4_')
      expect(() => JSON.parse(output), `redacted JSON must remain valid: ${output}`).not.toThrow()
      expect(scanText(output, allRules), `pass-2 idempotency failed for ${json} -> ${output}`).toEqual([])
    }
  })

  it('prevents placeholder-induced false negatives across multi-path lists, delimited URLs/domains, and trailing env tokens', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)

    // Multi-path Unix and Windows PATH values redact every user segment cleanly
    const unixPaths = 'PATHS=/Users/bob/app,/Users/alice_secret_user/.ssh/id_rsa'
    const unixRedacted = redactText(unixPaths, scanText(unixPaths, allRules))
    expect(unixRedacted.output).toBe('PATHS=/Users/[USER]/app,/Users/[USER]/.ssh/id_rsa')
    expect(scanText(unixRedacted.output, allRules)).toEqual([])

    const winPaths = 'PATH=C:\\Users\\bob\\bin;C:\\Users\\alice_secret_user\\bin'
    const winRedacted = redactText(winPaths, scanText(winPaths, allRules))
    expect(winRedacted.output).toBe('PATH=C:\\Users\\[USER]\\bin;C:\\Users\\[USER]\\bin')
    expect(scanText(winRedacted.output, allRules)).toEqual([])

    // Existing [USER] prefix never suppresses subsequent unredacted home paths
    const mixedUnixPaths = 'PATHS=/Users/[USER]/app,/Users/alice_secret_user/.ssh/id_rsa'
    const mixedUnixFindings = scanText(mixedUnixPaths, allRules)
    expect(mixedUnixFindings.map((f) => f.ruleId)).toEqual(['file-path'])
    expect(mixedUnixFindings[0]?.value).toBe('/Users/alice_secret_user')
    expect(redactText(mixedUnixPaths, mixedUnixFindings).output).toBe(
      'PATHS=/Users/[USER]/app,/Users/[USER]/.ssh/id_rsa',
    )

    const mixedWinPaths = 'PATH=C:\\Users\\[USER]\\bin;C:\\Users\\alice_secret_user\\bin'
    const mixedWinFindings = scanText(mixedWinPaths, allRules)
    expect(mixedWinFindings.map((f) => f.ruleId)).toEqual(['file-path'])
    expect(mixedWinFindings[0]?.value).toBe('C:\\Users\\alice_secret_user')

    // Delimited domains next to redacted URLs or [USER] paths remain detected
    for (const input of [
      'https://secret-internal.corp.com/v1,https://public.example.com/cb?[REDACTED_QUERY_1]',
      '/Users/[USER]/x,secret-internal.corp.com',
      '/Users/[USER]/foo;https://secret-internal.corp.com/admin',
    ]) {
      const findings = scanText(input, allRules)
      expect(
        findings.some((f) => f.ruleId === 'domain' && f.value === 'secret-internal.corp.com'),
        `expected domain detection on "${input}"`,
      ).toBe(true)
    }

    // Trailing unredacted value after Bearer placeholder in .env must still trigger env-secret-line
    const trailingEnv = 'API_TOKEN=Bearer [REDACTED_BEARER_TOKEN_1] real_unredacted_secret_999'
    const trailingFindings = scanText(trailingEnv, allRules)
    expect(trailingFindings.some((f) => f.ruleId === 'env-secret-line')).toBe(true)

    // Clean Bearer placeholder with optional trailing comment stays suppressed
    expect(scanText('API_TOKEN=Bearer [REDACTED_BEARER_TOKEN_1] # redacted', allRules)).toEqual([])
  })

  it('enforces pass-2 idempotency on multi-token env lines, quoted headers/connection strings, Nginx/URL bases, HTTP userinfo URLs, and path-embedded values', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const openAiA = ['sk', 'proj', 'a'.repeat(24)].join('-')
    const openAiB = ['sk', 'proj', 'b'.repeat(24)].join('-')
    const ghA = ['ghp', 'a'.repeat(24)].join('_')
    const ghB = ['ghp', 'b'.repeat(24)].join('_')
    const npmTok = ['npm', 'abcdefghijklmnopqrstuvwxyz123456'].join('_')

    const cases: Array<{ input: string; mustNotContain: string[]; mustContain?: string[] }> = [
      {
        input: `OPENAI_API_KEYS="${openAiA},${openAiB}"`,
        mustNotContain: [openAiA, openAiB],
        mustContain: ['OPENAI_API_KEYS="sk-[REDACTED_OPENAI_API_KEY_1],sk-[REDACTED_OPENAI_API_KEY_2]"'],
      },
      {
        input: `API_TOKEN="${ghA} ${ghB}"`,
        mustNotContain: [ghA, ghB],
        mustContain: ['API_TOKEN="[REDACTED_GITHUB_TOKEN_1] [REDACTED_GITHUB_TOKEN_2]"'],
      },
      {
        input: `NPM_TOKEN_LINE="//registry.npmjs.org/:_authToken=${npmTok}"`,
        mustNotContain: [npmTok],
        mustContain: ['NPM_TOKEN_LINE="//registry.npmjs.org/:_authToken=[REDACTED_NPM_AUTH_TOKEN_1]"'],
      },
      {
        input: 'CN_ID_SECRET="110101199003074514"',
        mustNotContain: ['110101199003074514'],
        mustContain: ['CN_ID_SECRET="110101************4"'],
      },
      {
        input:
          'MY_SECRET="DefaultEndpointsProtocol=https;AccountName=demo;AccountKey=abcdefghijklmnopqrstuvwxyz1234567890==;EndpointSuffix=core.windows.net"',
        mustNotContain: ['abcdefghijklmnopqrstuvwxyz1234567890=='],
        mustContain: ['MY_SECRET="[REDACTED_AZURE_STORAGE_CONNECTION_STRING_1]"'],
      },
      {
        input: 'AUTH_HEADER_SECRET="Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890"',
        mustNotContain: ['abcdefghijklmnop.qrstuvwxyz.1234567890'],
        mustContain: ['AUTH_HEADER_SECRET="Authorization: [REDACTED_AUTHORIZATION_1]"'],
      },
      {
        input: 'AUTH_HEADER_TOKEN="Authorization: Basic dXNlcjpzZWNyZXRwYXNzd29yZA=="',
        mustNotContain: ['dXNlcjpzZWNyZXRwYXNzd29yZA=='],
        mustContain: ['AUTH_HEADER_TOKEN="Authorization: Basic [REDACTED_BASIC_AUTH_1]"'],
      },
      {
        input: 'COOKIE_SECRET="Cookie: session=abc123; token=secret456"',
        mustNotContain: ['secret456'],
        mustContain: ['COOKIE_SECRET="Cookie: [REDACTED_COOKIE_1]"'],
      },
      {
        input: 'GET /proxy/api.example.com/login?token=abcdefghijklmnopqrstuvwxyz123456 HTTP/1.1',
        mustNotContain: ['abcdefghijklmnopqrstuvwxyz123456'],
        mustContain: ['GET /proxy/api.example.com/login?[REDACTED_QUERY_1] HTTP/1.1'],
      },
      {
        input: 'GET /api/v1.2.3/login?token=abcdefghijklmnopqrstuvwxyz123456 HTTP/1.1',
        mustNotContain: ['abcdefghijklmnopqrstuvwxyz123456'],
        mustContain: ['GET /api/v1.2.3/login?[REDACTED_QUERY_1] HTTP/1.1'],
      },
      {
        input: 'https://203.0.113.10:8443/items?page=1',
        mustNotContain: ['page=1'],
        mustContain: ['https://203.0.113.10:8443/items?[REDACTED_QUERY_1]'],
      },
      {
        input: 'https://192.168.1.23/items?page=1',
        mustNotContain: ['page=1'],
        mustContain: ['https://192.168.1.23/items?[REDACTED_QUERY_1]'],
      },
      {
        input: 'https://api.example.com/v1.2.3/items?page=1',
        mustNotContain: ['page=1'],
        mustContain: ['https://api.example.com/v1.2.3/items?[REDACTED_QUERY_1]'],
      },
      {
        input: 'https://user:pass@api.example.com/items?page=2',
        mustNotContain: ['user:pass', 'page=2'],
        mustContain: ['https://[REDACTED_URL_CREDENTIALS_1]@api.example.com/items?[REDACTED_QUERY_1]'],
      },
      {
        input: 'https://user:pass@api.example.com/items',
        mustNotContain: ['user:pass'],
        mustContain: ['https://[REDACTED_URL_CREDENTIALS_1]@api.example.com/items'],
      },
      {
        input: '/Users/alice/app-v1.2.3/index.ts',
        mustNotContain: ['/Users/alice', 'v1.2.3'],
        mustContain: ['/Users/[USER]/app-[REDACTED_VERSION_1]/index.ts'],
      },
      {
        input: '/Users/alice/192.168.1.23/app.log',
        mustNotContain: ['/Users/alice', '192.168.1.23'],
        mustContain: ['/Users/[USER]/192.168.x.x/app.log'],
      },
    ]

    for (const { input, mustNotContain, mustContain } of cases) {
      const pass1 = scanText(input, allRules)
      expect(pass1.length, `pass 1 must find sensitive content in "${input}"`).toBeGreaterThan(0)
      const { output } = redactText(input, pass1)
      for (const secret of mustNotContain) {
        expect(output, `output "${output}" must not contain "${secret}"`).not.toContain(secret)
      }
      for (const expected of mustContain ?? []) {
        expect(output, `output "${output}" must contain "${expected}"`).toContain(expected)
      }
      const pass2 = scanText(output, allRules)
      expect(pass2, `pass 2 must be empty for "${input}" -> "${output}"`).toEqual([])
    }
  })

  it('avoids false positives on English date/metric tokens for es-dni-nie and matches uppercase dev-saas token segments', () => {
    const enRules = getRulesForLocale('en')
    for (const benignLine of [
      '20261209 A new deployment started on cluster',
      'allocated 10485771 B in worker heap',
      'finished in 00000015 S without errors',
      'X0000000T',
    ]) {
      const findings = scanText(benignLine, enRules)
      expect(
        findings.filter((f) => f.ruleId === 'es-dni-nie'),
        `unexpected es-dni-nie finding on "${benignLine}"`,
      ).toEqual([])
    }

    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const neonUpper = ['napi', 'AbCdEf0123456789AbCdEf0123456789AbCd'].join('_')
    const glsaUpper = ['glsa', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6', 'A1B2C3D4'].join('_')
    const pmakUpper = ['PMAK', '0123456789ABCDEF01234567', '0123456789ABCDEF0123456789ABCDEF01'].join('-')

    const tokenSample = [`NEON=${neonUpper}`, `GRAFANA=${glsaUpper}`, `POSTMAN=${pmakUpper}`].join('\n')
    const findings = scanText(tokenSample, allRules)
    const ids = new Set(findings.map((f) => f.ruleId))
    expect(ids).toContain('neon-api-key')
    expect(ids).toContain('grafana-service-account-token')
    expect(ids).toContain('postman-api-key')
    const { output } = redactText(tokenSample, findings)
    expect(output).not.toContain(neonUpper)
    expect(output).not.toContain(glsaUpper)
    expect(output).not.toContain(pmakUpper)
    expect(scanText(output, allRules)).toEqual([])
  })

  it('redacts escaped JSON credentials inside HAR postData.text and response.content.text while preserving valid outer and inner JSON', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const refreshVal = 'rt_escaped_secret_1234567890abcd'
    const passwordVal = 'PassEscaped_99887766'
    const apiKeyVal = 'ak_escaped_secret_1234567890abcd'
    const sessionVal = 'sess_escaped_secret_1234567890ab'
    const clientSecretVal = 'cs_escaped_secret_1234567890abcd'
    const accessVal = 'at_escaped_secret_1234567890abcd'

    const harFragment = JSON.stringify({
      postData: {
        mimeType: 'application/json',
        text: JSON.stringify({
          password: passwordVal,
          refresh_token: refreshVal,
          api_key: apiKeyVal,
          session_id: sessionVal,
          client_secret: clientSecretVal,
        }),
      },
      response: {
        content: {
          mimeType: 'application/json',
          text: JSON.stringify({
            access_token: accessVal,
            refresh_token: refreshVal,
          }),
        },
      },
    })

    const pass1 = scanText(harFragment, allRules)
    const { output } = redactText(harFragment, pass1)

    for (const secret of [refreshVal, passwordVal, apiKeyVal, sessionVal, clientSecretVal, accessVal]) {
      expect(output).not.toContain(secret)
    }

    const parsedOuter = JSON.parse(output) as {
      postData: { text: string }
      response: { content: { text: string } }
    }
    const parsedReqBody = JSON.parse(parsedOuter.postData.text) as Record<string, string>
    const parsedRespBody = JSON.parse(parsedOuter.response.content.text) as Record<string, string>

    expect(parsedReqBody.password).toMatch(/^\[REDACTED_SECRET_FIELD_\d+\]$/)
    expect(parsedReqBody.refresh_token).toMatch(/^\[REDACTED_TOKEN_\d+\]$/)
    expect(parsedReqBody.api_key).toMatch(/^\[REDACTED_API_KEY_\d+\]$/)
    expect(parsedReqBody.session_id).toMatch(/^\[REDACTED_SESSION_ID_\d+\]$/)
    expect(parsedReqBody.client_secret).toMatch(/^\[REDACTED_OAUTH_CLIENT_SECRET_\d+\]$/)
    expect(parsedRespBody.access_token).toMatch(/^\[REDACTED_TOKEN_\d+\]$/)
    expect(parsedRespBody.refresh_token).toMatch(/^\[REDACTED_TOKEN_\d+\]$/)
    expect(scanText(output, allRules)).toEqual([])
  })

  it('redacts sensitive URL queries at high risk fail-closed while preserving medium-risk benign queries and pass-2 idempotency', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)

    // Sensitive query with sibling email and custom secret param -> entire query redacted fail-closed at high risk
    const sensitiveUrl =
      'https://api.example.com/v1/export?api_key=demo_tok_1234567890&user=alice@example.com&custom_secret=raw123'
    const sensitiveFindings = scanText(sensitiveUrl, allRules)
    expect(sensitiveFindings.map((f) => ({ id: f.ruleId, risk: f.risk }))).toEqual([
      { id: 'url-sensitive-query', risk: 'high' },
    ])
    const sensitiveRedacted = redactText(sensitiveUrl, sensitiveFindings)
    expect(sensitiveRedacted.output).toBe('https://api.example.com/v1/export?[REDACTED_QUERY_1]')
    expect(sensitiveRedacted.output).not.toContain('demo_tok_1234567890')
    expect(sensitiveRedacted.output).not.toContain('alice@example.com')
    expect(sensitiveRedacted.output).not.toContain('raw123')
    expect(scanText(sensitiveRedacted.output, allRules)).toEqual([])

    // URL-encoded sensitive key + userinfo + fragment
    const encodedUrl = 'https://admin:SecretPass99@api.example.com/v1/export?%61pi_key=demo_tok_9876543210#frag'
    const encodedRedacted = redactText(encodedUrl, scanText(encodedUrl, allRules))
    expect(encodedRedacted.output).toBe(
      'https://[REDACTED_URL_CREDENTIALS_1]@api.example.com/v1/export?[REDACTED_QUERY_1]',
    )
    expect(scanText(encodedRedacted.output, allRules)).toEqual([])

    // Nginx combined log Referer containing a sensitive query
    const nginxCombined =
      '203.0.113.10 - - [09/Dec/2026:10:00:00 +0000] "GET /dashboard HTTP/1.1" 200 1234 "https://api.example.com/v1/export?api_key=demo_tok_1234567890&user=alice@example.com" "Mozilla/5.0"'
    const nginxFindings = scanText(nginxCombined, allRules)
    expect(nginxFindings.some((f) => f.ruleId === 'url-sensitive-query' && f.risk === 'high')).toBe(true)
    const nginxRedacted = redactText(nginxCombined, nginxFindings)
    expect(nginxRedacted.output).toContain('"https://api.example.com/v1/export?[REDACTED_QUERY_1]"')
    expect(nginxRedacted.output).not.toContain('demo_tok_1234567890')
    expect(nginxRedacted.output).not.toContain('alice@example.com')
    expect(scanText(nginxRedacted.output, allRules)).toEqual([])

    // Benign query stays medium-risk so --min-risk high ignores it
    const benignUrl = 'https://example.com/list?page=2&sort=asc'
    const benignHighOnly = scanText(benignUrl, allRules, { filter: (c) => c.risk === 'high' })
    expect(benignHighOnly).toEqual([])
    const benignAll = scanText(benignUrl, allRules)
    expect(benignAll.map((f) => ({ id: f.ruleId, risk: f.risk }))).toEqual([
      { id: 'url-with-query', risk: 'medium' },
    ])

    // Non-sensitive query param containing an inner high-risk provider key stays pass-2 idempotent
    const syntheticKey = ['sk', 'proj', 'c'.repeat(24)].join('-')
    for (const urlWithInnerKey of [
      `https://example.com/search?q=${syntheticKey}`,
      `https://example.com/search?page=2&q=${syntheticKey}`,
    ]) {
      const pass1 = scanText(urlWithInnerKey, allRules)
      const { output } = redactText(urlWithInnerKey, pass1)
      expect(output).not.toContain(syntheticKey)
      expect(scanText(output, allRules)).toEqual([])
    }

    // OAuth callback URL (priority 87) remains above url-sensitive-query (priority 86)
    const oauthUrl = 'https://app.example.com/callback?code=abc123&state=secret&token=tok_demo_99887766'
    const oauthFindings = scanText(oauthUrl, allRules)
    expect(oauthFindings.map((f) => f.ruleId)).toEqual(['oauth-code-url'])
    expect(scanText(redactText(oauthUrl, oauthFindings).output, allRules)).toEqual([])
  })

  it('redacts HAR 1.2 sensitive pairs and cookie objects while avoiding false positives and preserving pass-2 idempotency', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)

    // Positive HAR sensitive pairs: HTTP/2 lowercase headers, reversed key order, escaped quotes in value, queryString/postData.params
    const positiveCases = [
      { json: '{"name":"authorization","value":"Bearer har_bearer_secret_1234567890"}', secret: 'har_bearer_secret_1234567890' },
      { json: '{"name":"cookie","value":"prefs=\\"dark\\"; sid=har_cookie_secret_9988"}', secret: 'har_cookie_secret_9988' },
      { json: '{"name":"set-cookie","value":"sid=har_set_cookie_7766; Path=/; HttpOnly"}', secret: 'har_set_cookie_7766' },
      { json: '{"name":"x-api-key","value":"har_apikey_short_123"}', secret: 'har_apikey_short_123' },
      { json: '{"name":"cf-access-jwt-assertion","value":"cf_jwt_opaque_value_123"}', secret: 'cf_jwt_opaque_value_123' },
      { json: '{"value":"sess_reversed_99887766","name":"session_id"}', secret: 'sess_reversed_99887766' },
      { json: '{"name":"client_secret","value":"cs_form_param_99887766"}', secret: 'cs_form_param_99887766' },
    ]

    for (const { json, secret } of positiveCases) {
      const pass1 = scanText(json, allRules)
      expect(pass1.map((f) => f.ruleId), `expected har-sensitive-pair on ${json}`).toEqual(['har-sensitive-pair'])
      const { output } = redactText(json, pass1)
      expect(output).not.toContain(secret)
      expect(() => JSON.parse(output), `redacted HAR pair must remain valid JSON: ${output}`).not.toThrow()
      expect(scanText(output, allRules), `pass-2 failed for ${json} -> ${output}`).toEqual([])
    }

    // Priority interaction: sensitive cookie with httpOnly -> har-sensitive-pair (88) beats har-cookie-object (86)
    const sensitiveCookie = '{"name":"session_id","value":"sess_priority_123456","httpOnly":true}'
    const sensitiveCookiePass1 = scanText(sensitiveCookie, allRules)
    expect(sensitiveCookiePass1.map((f) => f.ruleId)).toEqual(['har-sensitive-pair'])
    const sensitiveCookieRedacted = redactText(sensitiveCookie, sensitiveCookiePass1)
    expect(sensitiveCookieRedacted.output).toBe(
      '{"name":"session_id","value":"[REDACTED_HAR_SECRET_1]","httpOnly":true}',
    )
    expect(scanText(sensitiveCookieRedacted.output, allRules)).toEqual([])

    // Custom cookie object with sibling domain + expires: all 3 redact in Pass 1 and Pass 2 is empty
    const customCookie =
      '{"name":"_acme_u","value":"opaque_cookie_val","domain":"api.example.com","expires":"2026-12-09T12:00:00Z","httpOnly":true,"sameSite":"Lax"}'
    const customCookiePass1 = scanText(customCookie, allRules)
    expect(customCookiePass1.map((f) => f.ruleId).sort()).toEqual(['domain', 'har-cookie-object', 'timestamp'])
    const customCookieRedacted = redactText(customCookie, customCookiePass1)
    expect(customCookieRedacted.output).not.toContain('opaque_cookie_val')
    expect(customCookieRedacted.output).not.toContain('api.example.com')
    expect(customCookieRedacted.output).not.toContain('2026-12-09T12:00:00Z')
    expect(() => JSON.parse(customCookieRedacted.output)).not.toThrow()
    expect(scanText(customCookieRedacted.output, allRules)).toEqual([])

    // Negative cases: neither har-sensitive-pair nor har-cookie-object may fire
    const negativeCases = [
      '{"name":":authority","value":"api.example.com"}',
      '{"name":"author","value":"Alice"}',
      '{"name":"content-type","value":"application/json"}',
      '{"name":"accept","value":"*/*"}',
      '{"name":"user-agent","value":"Mozilla/5.0"}',
      '{"name":"host","value":"api.example.com"}',
      '{"name":"origin","value":"https://app.example.com"}',
      '{"name":"referer","value":"https://app.example.com/docs"}',
      '{"name":"cache-control","value":"no-cache"}',
      '{"name":"sec-fetch-site","value":"same-origin"}',
      '{"name":"constructor","value":"Object"}',
      '{"name":"toString","value":"fn"}',
      '{"name":"auth-toolkit","version":"1.0.0","value":"pkg-metadata","scripts":{"build":"tsc"}}',
    ]

    for (const benignJson of negativeCases) {
      const findings = scanText(benignJson, allRules)
      const harRuleIds = findings
        .map((f) => f.ruleId)
        .filter((id) => id === 'har-sensitive-pair' || id === 'har-cookie-object')
      expect(harRuleIds, `unexpected HAR rule hit on ${benignJson}`).toEqual([])
    }
  })

  it('redacts a complete realistic W3C HAR 1.2 document with valid JSON output, zero leaked secrets, and pass-2 idempotency', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const bearerToken = 'har_full_bearer_9988776655443322'
    const headerApiKey = 'har_full_x_api_key_887766'
    const queryApiKey = 'har_query_api_key_1234567890'
    const customQuerySecret = 'raw_custom_query_secret_99'
    const refererToken = 'har_referer_token_1234567890'
    const cookieSid = 'har_cookie_sid_1234567890'
    const customCookieVal = 'opaque_acme_cookie_778899'
    const formClientSecret = 'har_form_client_secret_1234567890'
    const bodyPassword = 'HarBodyPassword_998877'
    const bodyRefresh = 'har_body_refresh_1234567890abcdef'
    const respAccess = 'har_resp_access_1234567890abcdef'
    const respCookieVal = 'har_resp_cookie_556677'
    const setCookieHeaderVal = 'sid=har_resp_set_cookie_4455; Path=/; HttpOnly'

    const harFixture = JSON.stringify(
      {
        log: {
          version: '1.2',
          creator: { name: 'WebInspector', version: '537.36' },
          entries: [
            {
              startedDateTime: '2026-12-09T12:00:00.000Z',
              serverIPAddress: '203.0.113.10',
              request: {
                method: 'POST',
                url: `https://api.example.com/v1/export?api_key=${queryApiKey}&user=alice@example.com&custom_secret=${customQuerySecret}`,
                httpVersion: 'http/2.0',
                headers: [
                  { name: ':authority', value: 'api.example.com' },
                  { name: 'authorization', value: `Bearer ${bearerToken}` },
                  { name: 'cookie', value: `session_id=${cookieSid}; _acme_u=${customCookieVal}` },
                  { name: 'x-api-key', value: headerApiKey },
                  { name: 'content-type', value: 'application/json' },
                  { name: 'referer', value: `https://app.example.com/login?token=${refererToken}` },
                ],
                cookies: [
                  { name: 'session_id', value: cookieSid, httpOnly: true },
                  {
                    name: '_acme_u',
                    value: customCookieVal,
                    domain: 'api.example.com',
                    expires: '2026-12-09T18:00:00Z',
                    httpOnly: true,
                    sameSite: 'Lax',
                  },
                ],
                queryString: [
                  { name: 'api_key', value: queryApiKey },
                  { name: 'page', value: '2' },
                ],
                postData: {
                  mimeType: 'application/json',
                  params: [
                    { name: 'grant_type', value: 'refresh_token' },
                    { name: 'client_secret', value: formClientSecret },
                  ],
                  text: JSON.stringify({
                    password: bodyPassword,
                    refresh_token: bodyRefresh,
                    next_url: `https://api.example.com/v1/done?api_key=${queryApiKey}`,
                  }),
                },
              },
              response: {
                status: 200,
                headers: [
                  { name: 'content-type', value: 'application/json' },
                  { name: 'set-cookie', value: setCookieHeaderVal },
                ],
                cookies: [
                  {
                    name: '_resp_track',
                    value: respCookieVal,
                    expires: '2026-12-10T00:00:00Z',
                  },
                ],
                content: {
                  mimeType: 'application/json',
                  text: JSON.stringify({
                    access_token: respAccess,
                    refresh_token: bodyRefresh,
                  }),
                },
              },
            },
          ],
        },
      },
      null,
      2,
    )

    const pass1 = scanText(harFixture, allRules)
    const { output } = redactText(harFixture, pass1)

    for (const secret of [
      bearerToken,
      headerApiKey,
      queryApiKey,
      customQuerySecret,
      refererToken,
      cookieSid,
      customCookieVal,
      formClientSecret,
      bodyPassword,
      bodyRefresh,
      respAccess,
      respCookieVal,
      'har_resp_set_cookie_4455',
      'alice@example.com',
    ]) {
      expect(output, `HAR output must not leak ${secret}`).not.toContain(secret)
    }

    // Outer HAR JSON and inner escaped JSON bodies must both remain valid JSON
    const parsedHar = JSON.parse(output) as {
      log: {
        entries: Array<{
          request: {
            headers: Array<{ name: string; value: string }>
            queryString: Array<{ name: string; value: string }>
            postData: { params: Array<{ name: string; value: string }>; text: string }
          }
          response: {
            content: { text: string }
          }
        }>
      }
    }
    const entry = parsedHar.log.entries[0]
    expect(entry.request.headers.find((h) => h.name === 'content-type')?.value).toBe('application/json')
    expect(entry.request.queryString.find((q) => q.name === 'page')?.value).toBe('2')
    expect(entry.request.postData.params.find((p) => p.name === 'grant_type')?.value).toBe('refresh_token')
    expect(() => JSON.parse(entry.request.postData.text)).not.toThrow()
    expect(() => JSON.parse(entry.response.content.text)).not.toThrow()

    // Strict Pass-2 idempotency on the entire redacted HAR document
    expect(scanText(output, allRules)).toEqual([])
  })

  it('enforces full-URI credential priority order over url-sensitive-query, trailing webhook queries, and S3 presigned URLs', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const slackWebhookWithQuery = `${['https://hooks.slack.com', 'services', 'T00000000', 'B00000000', 'X'.repeat(24)].join('/')}?api_key=demo_tok_1234567890`
    const discordWebhookWithQuery =
      'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz?wait=true&token=tok_demo_998877'
    const feishuWebhookWithQuery =
      'https://open.feishu.cn/open-apis/bot/v2/hook/abc123def456?api_key=demo_tok_1234567890'
    const wecomWebhookWithQuery =
      'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abc123def456&api_key=demo_tok_1234567890'
    const dingtalkWebhookWithQuery = `${['https://oapi.dingtalk.com', 'robot', 'send?access_token=synthetic1234567890'].join('/')}&timestamp=1700000000&sign=sig_demo_998877`
    const sentryDsnWithQuery =
      'https://abcdef1234567890@o123456.ingest.sentry.io/9876543?api_key=demo_tok_1234567890'

    const fullUriCases: Array<{ input: string; expectedRule: string; placeholderPrefix: string }> = [
      { input: sentryDsnWithQuery, expectedRule: 'sentry-dsn', placeholderPrefix: '[REDACTED_SENTRY_DSN_' },
      { input: slackWebhookWithQuery, expectedRule: 'slack-webhook', placeholderPrefix: '[REDACTED_SLACK_WEBHOOK_' },
      { input: discordWebhookWithQuery, expectedRule: 'discord-webhook', placeholderPrefix: '[REDACTED_DISCORD_WEBHOOK_' },
      { input: feishuWebhookWithQuery, expectedRule: 'feishu-lark-webhook', placeholderPrefix: '[REDACTED_FEISHU_LARK_WEBHOOK_' },
      { input: wecomWebhookWithQuery, expectedRule: 'wecom-webhook', placeholderPrefix: '[REDACTED_WECOM_WEBHOOK_' },
      { input: dingtalkWebhookWithQuery, expectedRule: 'dingtalk-webhook', placeholderPrefix: '[REDACTED_DINGTALK_WEBHOOK_' },
      {
        input: 'https://app.example.com/callback?api_key=demo_tok_1234567890',
        expectedRule: 'webhook-url',
        placeholderPrefix: '[REDACTED_WEBHOOK_URL_',
      },
      {
        input: 'https://hooks.example.org/events?signature=sig_demo_99887766',
        expectedRule: 'webhook-url',
        placeholderPrefix: '[REDACTED_WEBHOOK_URL_',
      },
      {
        input: 'https://app.example.com/callback?code=abc123&state=secret&token=tok_demo_99887766',
        expectedRule: 'oauth-code-url',
        placeholderPrefix: '[REDACTED_OAUTH_CALLBACK_URL_',
      },
    ]

    for (const { input, expectedRule, placeholderPrefix } of fullUriCases) {
      const pass1 = scanText(input, allRules)
      expect(pass1.map((f) => ({ id: f.ruleId, risk: f.risk })), `expected ${expectedRule} on ${input}`).toEqual([
        { id: expectedRule, risk: 'high' },
      ])
      const { output } = redactText(input, pass1)
      expect(output.startsWith(placeholderPrefix), `expected ${output} to start with ${placeholderPrefix}`).toBe(true)
      expect(output).not.toContain('demo_tok_1234567890')
      expect(output).not.toContain('sig_demo_998877')
      expect(scanText(output, allRules), `pass-2 failed for ${input} -> ${output}`).toEqual([])
    }

    // AWS S3 presigned URL: redacted fail-closed at high risk (bucket + key + signature all gone)
    const presignedS3 = `https://private-bucket.s3.us-east-1.amazonaws.com/reports/q4.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=${awsAccessKeyIdExample}%2F20261209%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Signature=abcdef0123456789abcdef`
    const presignedHighOnly = scanText(presignedS3, allRules, { filter: (c) => c.risk === 'high' })
    expect(presignedHighOnly.map((f) => ({ id: f.ruleId, risk: f.risk }))).toEqual([
      { id: 'url-sensitive-query', risk: 'high' },
    ])
    const presignedRedacted = redactText(presignedS3, presignedHighOnly)
    expect(presignedRedacted.output).toBe('[REDACTED_S3_URL_1]')
    expect(presignedRedacted.output).not.toContain('private-bucket')
    expect(presignedRedacted.output).not.toContain('q4.pdf')
    expect(presignedRedacted.output).not.toContain('abcdef0123456789abcdef')
    expect(scanText(presignedRedacted.output, allRules)).toEqual([])

    // Unsigned S3 URLs stay medium-risk via s3-url
    for (const unsignedS3 of [
      's3://private-bucket/logs/app.log',
      'https://my-bucket.s3.amazonaws.com/report.pdf',
    ]) {
      expect(scanText(unsignedS3, allRules, { filter: (c) => c.risk === 'high' })).toEqual([])
      const medFindings = scanText(unsignedS3, allRules)
      expect(medFindings.map((f) => ({ id: f.ruleId, risk: f.risk }))).toEqual([{ id: 's3-url', risk: 'medium' }])
      const { output } = redactText(unsignedS3, medFindings)
      expect(output).toBe('[REDACTED_S3_URL_1]')
      expect(scanText(output, allRules)).toEqual([])
    }
  })

  it('redacts HTTP userinfo URLs at high risk, scopes url-with-query placeholder guards to rawQuery, and narrows around path secrets', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const openAiKey = ['sk', 'proj', 'd'.repeat(24)].join('-')
    const rawJwt = [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiJ1c2VyXzEyMzQifQ',
      'PathJwtSignature99887766',
    ].join('.')

    // HTTP userinfo + inner OpenAI key in non-sensitive query -> url-sensitive-query (85 > 80) redacts both in Pass 1
    const userinfoWithKey = `https://admin:MySecretPass123@example.com/search?q=${openAiKey}`
    const userinfoWithKeyFindings = scanText(userinfoWithKey, allRules)
    expect(userinfoWithKeyFindings.map((f) => ({ id: f.ruleId, risk: f.risk }))).toEqual([
      { id: 'url-sensitive-query', risk: 'high' },
    ])
    const userinfoWithKeyRedacted = redactText(userinfoWithKey, userinfoWithKeyFindings)
    expect(userinfoWithKeyRedacted.output).toBe(
      'https://[REDACTED_URL_CREDENTIALS_1]@example.com/search?[REDACTED_QUERY_1]',
    )
    expect(userinfoWithKeyRedacted.output).not.toContain('MySecretPass123')
    expect(userinfoWithKeyRedacted.output).not.toContain(openAiKey)
    expect(scanText(userinfoWithKeyRedacted.output, allRules)).toEqual([])

    // HTTP userinfo without query -> caught even under --min-risk high
    const userinfoOnly = 'https://admin:MySecretPass123@api.example.com/items'
    const userinfoHighOnly = scanText(userinfoOnly, allRules, { filter: (c) => c.risk === 'high' })
    expect(userinfoHighOnly.map((f) => ({ id: f.ruleId, risk: f.risk }))).toEqual([
      { id: 'url-sensitive-query', risk: 'high' },
    ])
    const userinfoOnlyRedacted = redactText(userinfoOnly, userinfoHighOnly)
    expect(userinfoOnlyRedacted.output).toBe('https://[REDACTED_URL_CREDENTIALS_1]@api.example.com/items')
    expect(scanText(userinfoOnlyRedacted.output, allRules)).toEqual([])

    // Already-redacted userinfo does not suppress an unredacted query string
    const redactedCredsRawQuery =
      'https://[REDACTED_URL_CREDENTIALS_1]@api.example.com/items?secret_param=raw_val_123'
    const redactedCredsFindings = scanText(redactedCredsRawQuery, allRules)
    expect(redactedCredsFindings.map((f) => f.ruleId)).toEqual(['url-with-query'])
    const redactedCredsOut = redactText(redactedCredsRawQuery, redactedCredsFindings).output
    expect(redactedCredsOut).toBe('https://[REDACTED_URL_CREDENTIALS_1]@api.example.com/items?[REDACTED_QUERY_1]')
    expect(redactedCredsOut).not.toContain('raw_val_123')
    expect(scanText(redactedCredsOut, allRules)).toEqual([])

    // Path-embedded JWT + query string -> JWT, domain, AND query string all redact on Pass 1
    const pathJwtUrl = `https://api.example.com/users/${rawJwt}/profile?page=2&custom=raw_123`
    const pathJwtFindings = scanText(pathJwtUrl, allRules)
    expect(pathJwtFindings.map((f) => f.ruleId).sort()).toEqual(['domain', 'jwt', 'url-with-query'])
    const pathJwtOut = redactText(pathJwtUrl, pathJwtFindings).output
    expect(pathJwtOut).toBe('https://[REDACTED_DOMAIN_1]/users/[REDACTED_JWT_1]/profile?[REDACTED_QUERY_1]')
    expect(pathJwtOut).not.toContain('PathJwtSignature99887766')
    expect(pathJwtOut).not.toContain('raw_123')
    expect(pathJwtOut).not.toContain('api.example.com')
    expect(scanText(pathJwtOut, allRules)).toEqual([])
  })

  it('preserves valid outer and inner HAR JSON across all 116 built-in rule examples, escaped headers, and paired H1 assignment delimiters', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)

    // 1. Automated invariant: wrapping EVERY built-in rule example inside HAR double-encoded postData.text
    for (const rule of allRules) {
      for (const sample of rule.examples ?? []) {
        const wrapped = JSON.stringify({ text: JSON.stringify({ field: sample }) })
        const pass1 = scanText(wrapped, allRules)
        const { output } = redactText(wrapped, pass1)
        let parsedOuter: { text: string } | undefined
        expect(() => {
          parsedOuter = JSON.parse(output) as { text: string }
        }, `outer JSON broken for ${rule.id} example "${sample}" -> ${output}`).not.toThrow()
        expect(() => {
          JSON.parse(parsedOuter!.text)
        }, `inner JSON broken for ${rule.id} example "${sample}" -> ${output}`).not.toThrow()
        expect(
          scanText(output, allRules),
          `pass-2 failed on double-encoded ${rule.id} example "${sample}" -> ${output}`,
        ).toEqual([])
      }
    }

    // 2. Explicit escaped header, SSH key, and connection-string preservation inside double-encoded HAR JSON
    const escapedHeaderCases = [
      { raw: 'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890', secret: 'qrstuvwxyz.1234567890' },
      { raw: 'Authorization: Basic dXNlcjpzZWNyZXRwYXNzd29yZA==', secret: 'dXNlcjpzZWNyZXRwYXNzd29yZA==' },
      { raw: 'Cookie: session=abc123; token=secret456', secret: 'secret456' },
      {
        raw: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakePublicKeyValueForTestingOnly user@example.com',
        secret: 'AAAAC3NzaC1lZDI1NTE5AAAAIFakePublicKeyValueForTestingOnly',
      },
      {
        raw: 'DefaultEndpointsProtocol=https;AccountName=demo;AccountKey=abcdefghijklmnopqrstuvwxyz1234567890==;EndpointSuffix=core.windows.net',
        secret: 'abcdefghijklmnopqrstuvwxyz1234567890==',
      },
      { raw: 'postgres://user:pass@db.local:5432/app', secret: 'user:pass' },
      { raw: 'redis://:secret@127.0.0.1:6379/0', secret: ':secret@' },
    ]
    for (const { raw, secret } of escapedHeaderCases) {
      const wrapped = JSON.stringify({ text: JSON.stringify({ field: raw }) })
      const pass1 = scanText(wrapped, allRules)
      expect(pass1.length, `expected finding for double-encoded "${raw}"`).toBeGreaterThan(0)
      const { output } = redactText(wrapped, pass1)
      expect(output).not.toContain(secret)
      const outer = JSON.parse(output) as { text: string }
      expect(() => JSON.parse(outer.text)).not.toThrow()
      expect(scanText(output, allRules), `pass-2 failed for "${raw}" -> ${output}`).toEqual([])
    }

    // 3. H1 paired-delimiter & escape-safe capture counterexamples
    const singleJsonEscapedQuote = '{"password":"SecretPassword123\\"TailSecret999"}'
    const singleOut = redactText(singleJsonEscapedQuote, scanText(singleJsonEscapedQuote, allRules)).output
    expect(singleOut).not.toContain('SecretPassword123')
    expect(singleOut).not.toContain('TailSecret999')
    expect(JSON.parse(singleOut)).toEqual({ password: '[REDACTED_SECRET_FIELD_1]' })
    expect(scanText(singleOut, allRules)).toEqual([])

    const doubleJsonH1Cases: Array<{ input: string; field: string; secrets: string[] }> = [
      {
        input: JSON.stringify({ text: JSON.stringify({ password: 'MySuperSecretPassword123!@#' }) }),
        field: 'password',
        secrets: ['MySuperSecretPassword123', '!@#'],
      },
      {
        input: JSON.stringify({ text: JSON.stringify({ password: 'SecretPassword123"TailSecret999' }) }),
        field: 'password',
        secrets: ['SecretPassword123', 'TailSecret999'],
      },
      {
        input: JSON.stringify({ text: JSON.stringify({ password: 'P@ssw0rd1234567890' }) }),
        field: 'password',
        secrets: ['P@ssw0rd1234567890'],
      },
      {
        input: '{"text":"{\\"refresh_token\\":\\"abcdefgh12345678\\\\/ijklmnop98765432\\"}"}',
        field: 'refresh_token',
        secrets: ['abcdefgh12345678', 'ijklmnop98765432'],
      },
      {
        input: JSON.stringify({ text: JSON.stringify({ password: 'SecretPassword123\\' }) }),
        field: 'password',
        secrets: ['SecretPassword123'],
      },
    ]
    for (const { input, field, secrets } of doubleJsonH1Cases) {
      const pass1 = scanText(input, allRules)
      expect(pass1.length, `expected H1 match on ${input}`).toBeGreaterThan(0)
      const { output } = redactText(input, pass1)
      for (const secret of secrets) {
        expect(output, `leaked "${secret}" in ${output}`).not.toContain(secret)
      }
      const outer = JSON.parse(output) as { text: string }
      const inner = JSON.parse(outer.text) as Record<string, string>
      expect(inner[field]).toMatch(/^\[REDACTED_[A-Z0-9_]+_\d+\]$/)
      expect(scanText(output, allRules), `pass-2 failed on ${input} -> ${output}`).toEqual([])
    }

    // Pure whitespace quoted values must not falsely trigger H1 rules
    expect(scanText('{"password":"                "}', allRules)).toEqual([])
  })

  it('stops URL query patterns before commas/semicolons in CSV rows and comma-delimited URL lists', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)

    const csvRow = '101,alice@example.com,https://api.example.com/v1/export?api_key=demo_tok_1234567890,200,203.0.113.10'
    const csvRedacted = redactText(csvRow, scanText(csvRow, allRules)).output
    expect(csvRedacted).toBe('101,a***@example.com,https://api.example.com/v1/export?[REDACTED_QUERY_1],200,203.0.x.x')
    expect(csvRedacted.split(',')).toHaveLength(5)
    expect(scanText(csvRedacted, allRules)).toEqual([])

    const commaUrls = 'https://a.example.com/cb?page=1,https://b.example.com/cb?api_key=short_key_12345'
    const highOnly = scanText(commaUrls, allRules, { filter: (c) => c.risk === 'high' })
    expect(highOnly.map((f) => ({ id: f.ruleId, value: f.value }))).toEqual([
      { id: 'url-sensitive-query', value: 'https://b.example.com/cb?api_key=short_key_12345' },
    ])
    const bothRedacted = redactText(commaUrls, scanText(commaUrls, allRules)).output
    expect(bothRedacted).toBe('https://a.example.com/cb?[REDACTED_QUERY_1],https://b.example.com/cb?[REDACTED_QUERY_1]')
    expect(scanText(bothRedacted, allRules)).toEqual([])
  })

  it('enforces HAR priority >110 fail-closed containment, expanded signature/key names, duplicate-value guards, and linear memoized scanning', () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)
    const slackUrl = ['https://hooks.slack.com', 'services', 'T00000000', 'B00000000', 'X'.repeat(24)].join('/')
    const pemHeader = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ')
    const pemFooter = ['-----END', 'PRIVATE', 'KEY-----'].join(' ')

    // 1. HAR priority (>110) beats oauth-code-url (87), slack-webhook (88), authorization-header (90), and private-key-block (100)
    const harContainmentCases = [
      {
        json: JSON.stringify({
          name: 'x-custom-secret',
          value: `prefix https://app.example.com/callback?code=abc123&state=secret suffix_secret_999`,
        }),
        expectedRule: 'har-sensitive-pair',
      },
      {
        json: JSON.stringify({
          name: 'x-webhook-secret',
          value: `prefix ${slackUrl} suffix_secret_999`,
        }),
        expectedRule: 'har-sensitive-pair',
      },
      {
        json: JSON.stringify({
          name: 'authorization',
          value: 'prefix Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890 suffix_secret_999',
        }),
        expectedRule: 'har-sensitive-pair',
      },
      {
        json: JSON.stringify({
          name: 'private_key',
          value: `prefix ${pemHeader}\nMIIEvQIBADANBgkqhkiG9w0BAQEF\n${pemFooter} suffix_secret_999`,
        }),
        expectedRule: 'har-sensitive-pair',
      },
      {
        json: JSON.stringify({
          name: '_acme_cookie',
          value: `prefix ${pemHeader}\nMIIEvQIBADANBgkqhkiG9w0BAQEF\n${pemFooter} suffix_secret_999`,
          httpOnly: true,
        }),
        expectedRule: 'har-cookie-object',
      },
    ]
    for (const { json, expectedRule } of harContainmentCases) {
      const pass1 = scanText(json, allRules)
      expect(pass1.map((f) => f.ruleId), `expected ${expectedRule} to own full HAR value in ${json}`).toEqual([
        expectedRule,
      ])
      const { output } = redactText(json, pass1)
      expect(output).not.toContain('suffix_secret_999')
      expect(() => JSON.parse(output)).not.toThrow()
      expect(scanText(output, allRules)).toEqual([])
    }

    // 2. Expanded HAR sensitive names aligned with url-sensitive-query & webhook signatures
    for (const sensitiveName of [
      'X-Amz-Signature',
      'access_key',
      'access-key',
      'accesskey',
      'private_key',
      'private-key',
      'sig',
      'signature',
      'stripe-signature',
      'x-hub-signature',
      'x-hub-signature-256',
      'x-slack-signature',
      'x-webhook-signature',
      'x-signature',
    ]) {
      const entry = JSON.stringify({ name: sensitiveName, value: 'raw_sig_or_key_val_9988' })
      const pass1 = scanText(entry, allRules)
      expect(pass1.map((f) => f.ruleId), `expected har-sensitive-pair for name "${sensitiveName}"`).toEqual([
        'har-sensitive-pair',
      ])
      const { output } = redactText(entry, pass1)
      expect(output).not.toContain('raw_sig_or_key_val_9988')
      expect(scanText(output, allRules)).toEqual([])
    }

    // Benign lookalike names stay negative
    for (const benignName of ['design', 'assign', 'signal', 'access-control-allow-origin', ':authority', 'author']) {
      const entry = JSON.stringify({ name: benignName, value: 'benign_val_123' })
      const harHits = scanText(entry, allRules).filter(
        (f) => f.ruleId === 'har-sensitive-pair' || f.ruleId === 'har-cookie-object',
      )
      expect(harHits, `unexpected HAR hit on "${benignName}"`).toEqual([])
    }

    // 3. Duplicate "value" keys validate each matched value independently
    for (const dupJson of [
      '{"name":"authorization","value":"Bearer real_secret_123456","value":"[REDACTED_HAR_SECRET_1]"}',
      '{"name":"authorization","value":"[REDACTED_HAR_SECRET_1]","value":"Bearer real_secret_123456"}',
    ]) {
      const pass1 = scanText(dupJson, allRules)
      expect(pass1.map((f) => f.ruleId)).toEqual(['har-sensitive-pair'])
      const { output } = redactText(dupJson, pass1)
      expect(output).not.toContain('real_secret_123456')
      expect(scanText(output, allRules)).toEqual([])
    }

    // 4. Memoized extractEnclosingFlatJsonObject scales linearly on 47.5 KB (6 x ~7.9 KB) repeated "value":"x" flat objects
    const repeatedProps = Array.from({ length: 650 }, () => '"value":"x"').join(',')
    const singleLargeObj = `{"name":"content-type",${repeatedProps}}`
    const largeFlatArray = `[${Array.from({ length: 6 }, () => singleLargeObj).join(',')}]`
    expect(largeFlatArray.length).toBeGreaterThan(45_000)

    const startedAt = performance.now()
    const perfFindings = scanText(largeFlatArray, allRules)
    const elapsedMs = performance.now() - startedAt
    expect(perfFindings).toEqual([])
    expect(elapsedMs).toBeLessThan(100)
  })

  it('avoids prose false positives in quoted secret keys, keeps partial-redacted fields & partial-mask URL queries pass-2 idempotent, and releases flat-JSON cache on microtask', async () => {
    const allRules = rulePacks.flatMap((pack) => pack.rules)

    // 1. Ordinary multi-word JSON prose / error messages under generic keys must not trigger secret rules
    const proseJson = JSON.stringify({
      pass: 'all 42 unit tests passed cleanly',
      token: 'Unexpected token < in JSON at position 0',
      password: 'Password must contain at least 12 characters',
      secret: 'line1\nline2_secret_message',
    })
    expect(scanText(proseJson, allRules, { filter: (c) => c.risk === 'high' })).toEqual([])
    expect(scanText(proseJson, allRules)).toEqual([])

    // 2. Quoted fields containing higher-priority inner matches remain pass-2 idempotent
    const syntheticOpenAi = ['sk', 'proj', 'z'.repeat(24)].join('-')
    for (const input of [
      JSON.stringify({ token: 'https://api.example.com/v1?api_key=demo_tok_1234567890' }),
      JSON.stringify({ api_key: `prod/${syntheticOpenAi}` }),
      JSON.stringify({ secret: 'GET /api/login?token=demo_tok_1234567890 HTTP/1.1' }),
    ]) {
      const pass1 = scanText(input, allRules)
      expect(pass1.length).toBeGreaterThan(0)
      const { output } = redactText(input, pass1)
      expect(output).not.toContain('demo_tok_1234567890')
      expect(output).not.toContain(syntheticOpenAi)
      expect(scanText(output, allRules), `pass-2 failed for ${input} -> ${output}`).toEqual([])
    }

    // 3. Regional partial-mask rules inside multi-param URL queries remain pass-2 idempotent
    const phoneUrl = 'https://example.com/lookup?phone=13812345678&page=2'
    const phonePass1 = scanText(phoneUrl, allRules)
    const phoneRedacted = redactText(phoneUrl, phonePass1)
    expect(phoneRedacted.output).toBe('https://example.com/lookup?[REDACTED_QUERY_1]')
    expect(scanText(phoneRedacted.output, allRules)).toEqual([])

    const idCardUrl = 'https://example.com/lookup?idcard=110101199003074514&page=2'
    const idCardPass1 = scanText(idCardUrl, allRules)
    const idCardRedacted = redactText(idCardUrl, idCardPass1)
    expect(idCardRedacted.output).not.toContain('110101199003074514')
    expect(scanText(idCardRedacted.output, allRules)).toEqual([])

    // 4. Microtask cache reset preserves correctness across consecutive scans
    const harA = '{"name":"x-api-key","value":"microtask_secret_a_1234"}'
    expect(scanText(harA, allRules).map((f) => f.ruleId)).toEqual(['har-sensitive-pair'])
    await Promise.resolve()
    expect(scanText(harA, allRules).map((f) => f.ruleId)).toEqual(['har-sensitive-pair'])
  })
})
