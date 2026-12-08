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
})
