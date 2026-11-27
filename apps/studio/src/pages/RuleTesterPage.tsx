import { useMemo, useState } from 'react'
import { LocalOnlyNotice } from '../components/LocalOnlyNotice'
import { PageHeader } from '../components/PageHeader'
import { redactText, scanText, type Finding, type RiskLevel } from '@maskrail/core'
import { useI18n, type MessageKey } from '../i18n'
import { getRulesFromPacks, rulePacks } from '@maskrail/rules'
import { copyToClipboard } from '../utils/clipboard'

const riskLabelKeys: Record<RiskLevel, MessageKey> = {
  high: 'common.high',
  medium: 'common.medium',
  low: 'common.low',
}

type PackFilter = 'all' | 'enabled' | 'disabled'

const packIcons = ['▱', '◉', 'GH', '☁', '▰', '💳', '▣', '⎈', 'N', 'ENV', '⌁', '⌬', '🇨🇳']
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

function countRulesByRisk(findings: Finding[]) {
  return findings.reduce(
    (acc, finding) => {
      acc[finding.risk] += 1
      return acc
    },
    { high: 0, medium: 0, low: 0 },
  )
}

function riskClass(risk: RiskLevel) {
  return risk === 'high' ? 'high' : risk === 'medium' ? 'medium' : 'low'
}

export function RuleTesterPage() {
  const { locale, t } = useI18n()
  const defaultPackIds = useMemo(() => rulePacks.filter((pack) => pack.defaultEnabled).map((pack) => pack.id), [])
  const [input, setInput] = useState(
    `aws_access_key_id = ${sampleAwsAccessKey}\naws_secret_access_key = ${sampleAwsSecretKey}\nopenai_api_key = ${sampleOpenAiKey}\ndatabase_url = postgres://user:pass@db.example.com:5432/app\nslack_webhook_url = ${sampleSlackWebhook}\nproprietary_token = prop_7c9f1a2b3d4e5f67890abcde\ncontact_email = alice@example.com\nphone_cn = +86 138 0013 8000`,
  )
  const [enabledPackIds, setEnabledPackIds] = useState(defaultPackIds)
  const [findings, setFindings] = useState<Finding[]>([])
  const [output, setOutput] = useState('')
  const [selectedPackId, setSelectedPackId] = useState(rulePacks[0]?.id ?? 'general')
  const [copied, setCopied] = useState(false)
  const [packFilter, setPackFilter] = useState<PackFilter>('all')
  const [showAllFindings, setShowAllFindings] = useState(false)

  const selectedPack = rulePacks.find((pack) => pack.id === selectedPackId) ?? rulePacks[0]
  const selectedPackLabel = selectedPack ? getRulePackLabel(selectedPack, locale) : { name: '', description: '' }
  const stats = countRulesByRisk(findings)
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
      <PageHeader eyebrow={t('rules.eyebrow')} title={t('rules.title')} description={t('rules.description')} />
      <LocalOnlyNotice />

      <section className="rules-shell">
        <aside className="panel rules-sidebar">
          <h2>{t('rules.filterLabel')}</h2>
          {([
            ['all', 'rules.filterAll', rulePacks.length],
            ['enabled', 'rules.filterEnabled', enabledPackIds.length],
            ['disabled', 'rules.filterDisabled', rulePacks.length - enabledPackIds.length],
          ] as const).map(([filter, labelKey, count]) => (
            <button
              key={filter}
              className={`rules-nav-item ${packFilter === filter ? 'active' : ''}`}
              aria-pressed={packFilter === filter}
              onClick={() => setPackFilter(filter)}
            >
              <span>{t(labelKey)}</span>
              <strong>{count}</strong>
            </button>
          ))}
        </aside>

        <div>
          <div className="rule-pack-grid">
            {visiblePacks.map((pack) => {
              const index = rulePacks.findIndex((item) => item.id === pack.id)
              const packLabel = getRulePackLabel(pack, locale)
              const enabled = enabledPackIds.includes(pack.id)
              return (
                <article key={pack.id} className="card rule-pack-card">
                  <span className={`icon-box ${index % 3 === 1 ? 'orange' : index % 3 === 2 ? 'green' : ''}`}>{packIcons[index] ?? '▦'}</span>
                  <button className="link-button" onClick={() => setSelectedPackId(pack.id)} style={{ textAlign: 'left' }}>
                    <strong style={{ display: 'block', color: '#081334' }}>{packLabel.name}</strong>
                    <small className="muted">{packLabel.description}</small>
                    <small className="muted" style={{ display: 'block', marginTop: 8 }}>
                      {t('rules.ruleCount', { count: pack.rules.length })}
                    </small>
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

          <section className="tester-grid">
            <div className="panel">
              <h2>{t('rules.stepInput')}</h2>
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
                {enabledPackIds.slice(0, 5).map((id) => (
                  <button
                    key={id}
                    className="badge removable-badge"
                    onClick={() => togglePack(id, false)}
                    aria-label={t('rules.removePack', {
                      name: getRulePackLabel(packById.get(id) ?? { id, name: id, description: '' }, locale).name,
                    })}
                  >
                    {getRulePackLabel(packById.get(id) ?? { id, name: id, description: '' }, locale).name}{' '}
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
              <button className="button primary" onClick={runTest}>
                ▷ {t('rules.runTest')}
              </button>
              <p className="muted">{t('rules.localOnly')}</p>
            </div>

            <div className="panel">
              <h2>{t('rules.stepResults')}</h2>
              <div className="risk-tabs">
                <span className="risk-pill high">{t('rules.highRisk', { count: stats.high })}</span>
                <span className="risk-pill medium">{t('rules.mediumRisk', { count: stats.medium })}</span>
                <span className="risk-pill low">{t('rules.lowRisk', { count: stats.low })}</span>
                <span className="badge">{t('rules.totalCount', { count: findings.length })}</span>
              </div>
              <div className="table-scroll" tabIndex={0} aria-label={t('rules.stepResults')}>
                <table className="result-table" style={{ marginTop: '0.8rem' }}>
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
                            <span className={`risk-pill ${riskClass(finding.risk)}`}>{t(riskLabelKeys[finding.risk])}</span>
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
                  className="link-button"
                  style={{ marginTop: '0.8rem' }}
                  onClick={() => setShowAllFindings((current) => !current)}
                >
                  {showAllFindings ? t('rules.showLess') : `${t('rules.showAll', { count: findings.length })} →`}
                </button>
              ) : null}
            </div>

            <div className="panel">
              <h2>{t('rules.stepPreview')}</h2>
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
              <button className="button" onClick={copyPreview} disabled={!output} style={{ marginTop: '0.8rem' }}>
                ⧉ {copied ? t('common.copied') : t('rules.copyPreview')}
              </button>
            </div>
          </section>

          <section className="panel" style={{ marginTop: '1rem' }}>
            <h2>{t('rules.detailsTitle', { name: selectedPackLabel.name })}</h2>
            <div className="table-scroll" tabIndex={0} aria-label={t('rules.detailsTitle', { name: selectedPackLabel.name })}>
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
                  {selectedPack?.rules.slice(0, 6).map((rule) => (
                    <tr key={rule.id}>
                      <td>{rule.id}</td>
                      <td><span className={`risk-pill ${riskClass(rule.risk)}`}>{t(riskLabelKeys[rule.risk])}</span></td>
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

          <section className="feature-strip" style={{ marginTop: '1rem' }}>
            <div className="feature-item">
              <span className="icon-box">▰</span>
              <span>
                <strong>{t('rules.communityTitle')}</strong>
                <small>{t('rules.communityBody')}</small>
              </span>
            </div>
            <div className="feature-item">
              <span className="icon-box">▤</span>
              <span>
                <strong>{t('rules.examplesTitle')}</strong>
                <small>{t('rules.examplesBody')}</small>
              </span>
            </div>
          </section>
        </div>
      </section>
    </>
  )
}
