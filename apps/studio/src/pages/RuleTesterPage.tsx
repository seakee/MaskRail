import { useMemo, useState } from 'react'
import { redactText, scanText, type Finding, type RiskLevel } from '@maskrail/core'
import { getRulesFromPacks, rulePacks } from '@maskrail/rules'
import { PageHeader } from '../components/PageHeader'
import { useI18n, type MessageKey } from '../i18n'
import { copyToClipboard } from '../utils/clipboard'

const riskLabelKeys: Record<RiskLevel, MessageKey> = {
  high: 'common.high',
  medium: 'common.medium',
  low: 'common.low',
}

type PackFilter = 'all' | 'enabled' | 'disabled'

const sampleAwsAccessKey = `AKIA${'A'.repeat(16)}`
const sampleAwsSecretKey = 'A'.repeat(40)
const sampleSlackWebhook = ['https://hooks.slack.com', 'services', 'T00000000', 'B00000000', 'X'.repeat(24)].join('/')
const sampleOpenAiKey = `sk-proj-${'a'.repeat(24)}`

const zhRulePackLabels: Record<string, { name: string; description: string }> = {
  general: {
    name: '通用',
    description: '常见令牌、请求头、邮箱、IP、文件路径、URL、域名、时间戳和版本号。',
  },
  'ai-api': {
    name: 'AI API',
    description: 'OpenAI 兼容服务和 AI 编程工具的 API Key。',
  },
  'ai-tools': {
    name: 'AI 工具',
    description: 'Claude Code、Codex、MCP 和 AI 开发工具日志。',
  },
  github: {
    name: 'GitHub',
    description: 'GitHub 个人访问令牌、细粒度令牌和 OAuth 令牌。',
  },
  cloud: {
    name: '云服务',
    description: '云服务凭证和连接字符串。',
  },
  payments: {
    name: '支付',
    description: '支付服务商密钥和账单服务凭证。',
  },
  docker: {
    name: 'Docker',
    description: '日志或 compose 文件中常见的容器与基础设施密钥。',
  },
  kubernetes: {
    name: 'Kubernetes',
    description: 'Kubernetes Secret 清单和 kubeconfig 凭证。',
  },
  nginx: {
    name: 'Nginx',
    description: 'Nginx 与反向代理访问日志中常见的请求密钥。',
  },
  env: {
    name: 'ENV',
    description: '.env 和 shell 风格的敏感变量赋值。',
  },
  web: {
    name: 'Web',
    description: 'Web 请求、会话、OAuth 和前端配置值。',
  },
  webhook: {
    name: 'Webhook',
    description: '常见服务的 Webhook URL 和机器人令牌。',
  },
  china: {
    name: '中国',
    description: '中国大陆常见个人敏感信息模式。',
  },
}

function getRulePackLabel(pack: { id: string; name: string; description: string }, locale: string) {
  return locale === 'zh-CN' ? (zhRulePackLabels[pack.id] ?? pack) : pack
}

export function RuleTesterPage() {
  const { locale, t } = useI18n()
  const defaultPackIds = useMemo(() => rulePacks.filter((pack) => pack.defaultEnabled).map((pack) => pack.id), [])
  const [input, setInput] = useState(
    `aws_access_key_id = ${sampleAwsAccessKey}\naws_secret_access_key = ${sampleAwsSecretKey}\nopenai_api_key = ${sampleOpenAiKey}\ndatabase_url = postgres://user:pass@db.example.com:5432/app\nslack_webhook_url = ${sampleSlackWebhook}\nproprietary_token = prop_7c9f1a2b3d4e5f67890abcde\ncontact_email = alice@example.com\nphone_cn = +86 138 0013 8000`,
  )
  const [enabledPackIds, setEnabledPackIds] = useState(defaultPackIds)
  const [findings, setFindings] = useState<Finding[]>(() => scanText(input, getRulesFromPacks(defaultPackIds)))
  const [output, setOutput] = useState(() => redactText(input, scanText(input, getRulesFromPacks(defaultPackIds))).output)
  const [selectedPackId, setSelectedPackId] = useState(rulePacks[0]?.id ?? 'general')
  const [copied, setCopied] = useState(false)
  const [packFilter, setPackFilter] = useState<PackFilter>('all')
  const [showAllFindings, setShowAllFindings] = useState(false)

  const selectedPack = rulePacks.find((pack) => pack.id === selectedPackId) ?? rulePacks[0]
  const selectedPackLabel = selectedPack ? getRulePackLabel(selectedPack, locale) : { name: '', description: '' }
  const stats = findings.reduce(
    (acc, finding) => {
      acc[finding.risk] += 1
      return acc
    },
    { high: 0, medium: 0, low: 0 },
  )
  const packById = useMemo(() => new Map(rulePacks.map((pack) => [pack.id, pack])), [])
  const packIdByRuleId = useMemo(
    () => new Map(rulePacks.flatMap((pack) => pack.rules.map((rule) => [rule.id, pack.id] as const))),
    [],
  )
  const visiblePacks = rulePacks.filter((pack) => {
    const enabled = enabledPackIds.includes(pack.id)
    return packFilter === 'all' || (packFilter === 'enabled' ? enabled : !enabled)
  })
  const visibleFindings = showAllFindings ? findings : findings.slice(0, 8)
  const selectedPackEnabled = selectedPack ? enabledPackIds.includes(selectedPack.id) : false

  function runTest() {
    const rules = getRulesFromPacks(enabledPackIds)
    const nextFindings = scanText(input, rules)
    setFindings(nextFindings)
    setOutput(redactText(input, nextFindings).output)
    setShowAllFindings(false)
  }

  function togglePack(id: string, enabled: boolean) {
    setEnabledPackIds((current) => {
      const next = enabled ? [...new Set([...current, id])] : current.filter((item) => item !== id)
      const nextFindings = scanText(input, getRulesFromPacks(next))
      setFindings(nextFindings)
      setOutput(redactText(input, nextFindings).output)
      setShowAllFindings(false)
      return next
    })
  }

  async function copyPreview() {
    if (!output) {
      return
    }
    await copyToClipboard(output)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <>
      <PageHeader
        compact
        showLocalBadge
        eyebrow={t('rules.eyebrow')}
        title={t('rules.title')}
        description={t('rules.description')}
      />

      <section className="tester-grid">
        <div className="panel">
          <div className="panel-heading" style={{ marginBottom: 0 }}>
            <h2>{t('rules.stepInput')}</h2>
            <button type="button" className="button compact primary" onClick={runTest}>
              {t('rules.runTest')}
            </button>
          </div>
          <textarea
            className="text-input"
            value={input}
            onChange={(event) => {
              setInput(event.currentTarget.value)
              setFindings([])
              setOutput('')
              setShowAllFindings(false)
            }}
            aria-label={t('rules.inputLabel')}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            data-gramm="false"
          />
          <div className="pill-row">
            {enabledPackIds.slice(0, 5).map((id) => {
              const label = getRulePackLabel(packById.get(id) ?? { id, name: id, description: '' }, locale).name
              return (
                <button
                  key={id}
                  type="button"
                  className="badge removable-badge"
                  onClick={() => togglePack(id, false)}
                  aria-label={t('rules.removePack', { name: label })}
                >
                  {label} <span aria-hidden="true">×</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading" style={{ marginBottom: 0 }}>
            <h2>{t('rules.stepResults')}</h2>
            <span className="badge">{t('rules.totalCount', { count: findings.length })}</span>
          </div>
          <div className="risk-tabs">
            <span className="risk-pill high">{t('rules.highRisk', { count: stats.high })}</span>
            <span className="risk-pill medium">{t('rules.mediumRisk', { count: stats.medium })}</span>
            <span className="risk-pill low">{t('rules.lowRisk', { count: stats.low })}</span>
          </div>
          <div className="table-scroll" tabIndex={0} aria-label={t('rules.stepResults')}>
            <table className="result-table">
              <thead>
                <tr>
                  <th>{t('rules.findingContent')}</th>
                  <th>{t('rules.riskLevel')}</th>
                  <th>{t('rules.sourcePack')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleFindings.map((finding) => {
                  const sourcePack = packById.get(packIdByRuleId.get(finding.ruleId) ?? '')
                  return (
                    <tr key={finding.id}>
                      <td>{finding.maskedPreview}</td>
                      <td>
                        <span className={`risk-pill ${finding.risk}`}>{t(riskLabelKeys[finding.risk])}</span>
                      </td>
                      <td>{sourcePack ? getRulePackLabel(sourcePack, locale).name : finding.category}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {findings.length > 8 ? (
            <button
              type="button"
              className="link-button"
              onClick={() => setShowAllFindings((current) => !current)}
            >
              {showAllFindings ? t('rules.showLess') : `${t('rules.showAll', { count: findings.length })} →`}
            </button>
          ) : null}
        </div>

        <div className="panel">
          <div className="panel-heading" style={{ marginBottom: 0 }}>
            <h2>{t('rules.stepPreview')}</h2>
            <button type="button" className="button compact" onClick={() => void copyPreview()} disabled={!output}>
              {copied ? t('common.copied') : t('rules.copyPreview')}
            </button>
          </div>
          <textarea
            className="text-input output"
            value={output}
            readOnly
            aria-label={t('rules.outputLabel')}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            data-gramm="false"
          />
          <p className="muted" style={{ fontSize: '0.8rem' }}>
            {t('rules.localOnly')}
          </p>
        </div>
      </section>

      <section className="rules-bottom-grid">
        <aside className="panel rules-pack-panel">
          <div className="panel-heading">
            <h2>{t('rules.filterLabel')}</h2>
            <span className="badge">
              {enabledPackIds.length}/{rulePacks.length}
            </span>
          </div>

          <div className="rules-filter-row">
            {([
              ['all', 'rules.filterAll', rulePacks.length],
              ['enabled', 'rules.filterEnabled', enabledPackIds.length],
              ['disabled', 'rules.filterDisabled', rulePacks.length - enabledPackIds.length],
            ] as const).map(([filter, labelKey, count]) => (
              <button
                key={filter}
                type="button"
                className={`rules-nav-item${packFilter === filter ? ' active' : ''}`}
                aria-pressed={packFilter === filter}
                onClick={() => setPackFilter(filter)}
              >
                <span>{t(labelKey)}</span>
                <strong>{count}</strong>
              </button>
            ))}
          </div>

          <div className="rule-pack-list">
            {visiblePacks.map((pack) => {
              const packLabel = getRulePackLabel(pack, locale)
              const enabled = enabledPackIds.includes(pack.id)
              const selected = pack.id === selectedPack?.id
              return (
                <article key={pack.id} className={`rule-pack-card${selected ? ' selected' : ''}`}>
                  <button
                    type="button"
                    className="rule-pack-select"
                    onClick={() => setSelectedPackId(pack.id)}
                  >
                    <strong>{packLabel.name}</strong>
                    <small>{t('rules.ruleCount', { count: pack.rules.length })}</small>
                  </button>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={enabled}
                      aria-label={t(enabled ? 'rules.disablePack' : 'rules.enablePack', { name: packLabel.name })}
                      onChange={(event) => togglePack(pack.id, event.currentTarget.checked)}
                    />
                    <span />
                  </label>
                </article>
              )
            })}
            {visiblePacks.length === 0 ? <p className="muted">{t('rules.noPacks')}</p> : null}
          </div>
        </aside>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{t('rules.detailsTitle', { name: selectedPackLabel.name })}</h2>
              <p className="muted" style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>
                {selectedPackLabel.description}
              </p>
            </div>
            <span className={`badge${selectedPackEnabled ? '' : ' muted'}`}>
              ● {t(selectedPackEnabled ? 'rules.enabledStatus' : 'rules.disabledStatus')}
            </span>
          </div>

          <div
            className="table-scroll"
            tabIndex={0}
            aria-label={t('rules.detailsTitle', { name: selectedPackLabel.name })}
          >
            <table className="result-table">
              <thead>
                <tr>
                  <th>{t('rules.ruleName')}</th>
                  <th>{t('rules.riskLevel')}</th>
                  <th>{t('rules.example')}</th>
                  <th>{t('rules.placeholder')}</th>
                  <th>{t('rules.status')}</th>
                </tr>
              </thead>
              <tbody>
                {selectedPack?.rules.map((rule) => (
                  <tr key={rule.id}>
                    <td>{rule.id}</td>
                    <td>
                      <span className={`risk-pill ${rule.risk}`}>{t(riskLabelKeys[rule.risk])}</span>
                    </td>
                    <td>{rule.examples?.[0] ?? '-'}</td>
                    <td>[{rule.placeholder}]</td>
                    <td className={selectedPackEnabled ? 'success' : 'muted'}>
                      ● {t(selectedPackEnabled ? 'rules.enabledStatus' : 'rules.disabledStatus')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </>
  )
}
