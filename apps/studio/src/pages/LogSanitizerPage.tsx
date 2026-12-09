import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { redactText, scanText, type Finding } from '@maskrail/core'
import { getDefaultPackIdsForLocale, getRulesFromPacks, rulePacks } from '@maskrail/rules'
import { FindingList } from '../components/FindingList'
import { PageHeader } from '../components/PageHeader'
import { useI18n } from '../i18n'
import { copyToClipboard } from '../utils/clipboard'
import { downloadText } from '../utils/download'
import { LocalTextFileError, readLocalTextFile } from '../utils/localTextFile'
import { getRulePackLabel } from '../utils/rulePackLabels'

const sampleSlackWebhook = ['https://hooks.slack.com', 'services', 'T00000000', 'B00000000', 'X'.repeat(24)].join('/')
const sampleAwsAccessKey = `AKIA${'A'.repeat(16)}`
const sampleAwsSecretKey = 'A'.repeat(40)
const sampleGithubToken = `ghp_${'a'.repeat(24)}`
const sampleOpenAiKey = `sk-proj-${'a'.repeat(24)}`
const sampleStripeSecret = ['sk', 'live', '51H8...aZ9p'].join('_')

const sampleLog = `2025-05-15T10:21:42Z INFO  User login
user: alice@example.com
ip: 192.168.1.108
method: POST /api/v1/login
Authorization: Bearer ${sampleOpenAiKey}
OpenAI API Key: ${sampleOpenAiKey}
JWT: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Cookie: sessionid=abc123def4567890abcdef
database_url: postgres://user:pass@db.example.com:5432/app
local_file: /Users/alice/Downloads/prod-config.env
webhook: ${sampleSlackWebhook}
S3 Access Key: ${sampleAwsAccessKey}
S3 Secret Key: ${sampleAwsSecretKey}
GitHub Token: ${sampleGithubToken}
Stripe Secret Key: ${sampleStripeSecret}
Private Key: -----BEGIN PRIVATE KEY-----
MIIBvgIBADANBgkqhkiG9w0BAQEFAASC...
-----END PRIVATE KEY-----
End of log.`

function formatBytes(value: string) {
  return `${Math.max(0.1, value.length / 1024).toFixed(1)} KB`
}

export function LogSanitizerPage() {
  const { locale, t } = useI18n()
  const defaultPackIds = useMemo(() => getDefaultPackIdsForLocale(locale), [locale])
  const [input, setInput] = useState('')
  const [enabledPackIds, setEnabledPackIds] = useState<string[]>(defaultPackIds)
  const [hasCustomizedPacks, setHasCustomizedPacks] = useState(false)
  const [disabledFindingIds, setDisabledFindingIds] = useState<Set<string>>(() => new Set())
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false)
  useEffect(() => {
    if (!hasCustomizedPacks) {
      setEnabledPackIds(defaultPackIds)
      setDisabledFindingIds(new Set())
    }
  }, [defaultPackIds, hasCustomizedPacks])
  const [showEnabledOnly, setShowEnabledOnly] = useState(false)
  const [copiedMode, setCopiedMode] = useState<'plain' | 'md' | null>(null)
  const [clearPending, setClearPending] = useState(false)
  const [fileStatus, setFileStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const rules = useMemo(() => getRulesFromPacks(enabledPackIds), [enabledPackIds])

  const { findings, output, scanMs } = useMemo(() => {
    if (!input) {
      return { findings: [] as Finding[], output: '', scanMs: 0 }
    }
    const start = performance.now()
    const rawFindings = scanText(input, rules)
    const merged = rawFindings.map((finding) =>
      disabledFindingIds.has(finding.id) ? { ...finding, enabled: false } : finding,
    )
    const redacted = redactText(input, merged).output
    const elapsed = Math.max(1, Math.round(performance.now() - start))
    return { findings: merged, output: redacted, scanMs: elapsed }
  }, [input, rules, disabledFindingIds])

  const stats = useMemo(
    () =>
      findings.reduce(
        (acc, finding) => {
          acc[finding.risk] += 1
          return acc
        },
        { high: 0, medium: 0, low: 0 },
      ),
    [findings],
  )

  const enabledFindings = useMemo(() => findings.filter((finding) => finding.enabled), [findings])
  const visibleFindings = showEnabledOnly ? enabledFindings : findings

  useEffect(() => {
    if (!clearPending) {
      return
    }
    const timeout = window.setTimeout(() => setClearPending(false), 4000)
    return () => window.clearTimeout(timeout)
  }, [clearPending])

  function handleToggleFinding(id: string, enabled: boolean) {
    setDisabledFindingIds((current) => {
      const next = new Set(current)
      if (enabled) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function handleTogglePack(id: string, enabled: boolean) {
    setHasCustomizedPacks(true)
    setEnabledPackIds((current) => (enabled ? [...new Set([...current, id])] : current.filter((item) => item !== id)))
    setDisabledFindingIds(new Set())
  }

  async function copyPlain() {
    if (!output) {
      return
    }
    await copyToClipboard(output)
    setCopiedMode('plain')
    window.setTimeout(() => setCopiedMode(null), 1500)
  }

  async function copyMarkdown() {
    if (!output) {
      return
    }
    await copyToClipboard(`\`\`\`txt\n${output}\n\`\`\``)
    setCopiedMode('md')
    window.setTimeout(() => setCopiedMode(null), 1500)
  }

  function loadSample() {
    setInput(sampleLog)
    setDisabledFindingIds(new Set())
    setFileStatus(null)
    setClearPending(false)
  }

  async function importLocalFile(event: ChangeEvent<HTMLInputElement>) {
    const target = event.currentTarget
    const file = target.files?.[0]
    target.value = ''
    if (!file) {
      return
    }

    try {
      const result = await readLocalTextFile(file)
      setInput(result.text)
      setDisabledFindingIds(new Set())
      setFileStatus({ kind: 'success', message: t('log.fileLoaded', { name: result.name }) })
      setClearPending(false)
    } catch (error) {
      const code = error instanceof LocalTextFileError ? error.code : 'read-failed'
      const message =
        code === 'too-large'
          ? t('log.fileTooLarge')
          : code === 'unsupported'
            ? t('log.fileUnsupported')
            : code === 'invalid-utf8'
              ? t('log.fileInvalidUtf8')
              : t('log.fileReadFailed')
      setFileStatus({ kind: 'error', message })
    }
  }

  function requestClear() {
    if (!input) {
      return
    }
    if (!clearPending) {
      setClearPending(true)
      return
    }
    setInput('')
    setDisabledFindingIds(new Set())
    setClearPending(false)
    setFileStatus(null)
  }

  return (
    <>
      <PageHeader
        compact
        showLocalBadge
        eyebrow={t('log.eyebrow')}
        title={t('log.title')}
        description={t('log.description')}
      />

      <section className="panel flush">
        <div className="toolbar-row">
          <div className="button-row">
            <button
              type="button"
              className="button compact"
              aria-expanded={rulesDrawerOpen}
              onClick={() => setRulesDrawerOpen((open) => !open)}
            >
              {t('log.rulePacks')} ({enabledPackIds.length}/{rulePacks.length})
            </button>
            <button type="button" className="button compact" onClick={loadSample}>
              {t('log.importSample')}
            </button>
            <button type="button" className="button compact" onClick={() => fileInputRef.current?.click()}>
              {t('log.importFromFile')}
            </button>
            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              accept=".env,.har,.json,.log,.md,.toml,.txt,.yaml,.yml,application/har+json,application/json,text/plain"
              aria-label={t('log.fileInputLabel')}
              onChange={importLocalFile}
            />
          </div>

          <div className="button-row">
            <button type="button" className="button compact primary" onClick={() => void copyPlain()} disabled={!output}>
              {copiedMode === 'plain' ? t('common.copied') : t('log.copyPreview')}
            </button>
            <button type="button" className="button compact" onClick={() => void copyMarkdown()} disabled={!output}>
              {copiedMode === 'md' ? t('common.copied') : t('common.copyMarkdown')}
            </button>
            <button
              type="button"
              className="button compact"
              onClick={() => downloadText(output, 'maskrail-redacted.txt')}
              disabled={!output}
            >
              {t('log.downloadTxt')}
            </button>
            <button
              type="button"
              className="button compact"
              onClick={() =>
                downloadText(`\`\`\`txt\n${output}\n\`\`\``, 'maskrail-redacted.md', 'text/markdown;charset=utf-8')
              }
              disabled={!output}
            >
              {t('log.downloadMd')}
            </button>
            {clearPending ? (
              <button type="button" className="button compact" onClick={() => setClearPending(false)}>
                {t('log.cancelClear')}
              </button>
            ) : null}
            <button
              type="button"
              className={`button compact${clearPending ? ' danger' : ''}`}
              disabled={!input}
              onClick={requestClear}
            >
              {clearPending ? t('log.confirmClear') : t('common.clear')}
            </button>
          </div>
        </div>

        {rulesDrawerOpen ? (
          <div className="rule-drawer">
            <div className="rule-drawer-grid">
              {rulePacks.map((pack) => {
                const checked = enabledPackIds.includes(pack.id)
                return (
                  <label key={pack.id} className="rule-check-chip">
                    <span className="rule-check-chip-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => handleTogglePack(pack.id, event.currentTarget.checked)}
                      />
                      <span>{getRulePackLabel(pack, locale).name}</span>
                    </span>
                    <span className="muted">{pack.rules.length}</span>
                  </label>
                )
              })}
            </div>
          </div>
        ) : null}

        {fileStatus ? (
          <div
            className={`status-banner ${fileStatus.kind}`}
            role={fileStatus.kind === 'error' ? 'alert' : 'status'}
          >
            {fileStatus.message}
          </div>
        ) : null}

        <div className="workspace three-column">
          <div className="code-panel">
            <div className="code-panel-header danger">
              <span>{t('log.originalLogs')}</span>
              <span className="muted">
                {t('log.lineCount', { count: input.split('\n').filter(Boolean).length })} · {formatBytes(input)}
              </span>
            </div>
            <textarea
              className="text-input"
              value={input}
              onChange={(event) => {
                setInput(event.currentTarget.value)
                setDisabledFindingIds(new Set())
                setFileStatus(null)
                setClearPending(false)
              }}
              placeholder={t('log.placeholder')}
              aria-label={t('log.originalLogs')}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              data-gramm="false"
            />
          </div>

          <div className="code-panel">
            <div className="code-panel-header success">
              <span>{t('log.redactedPreview')}</span>
              <span className="muted">
                {t('log.lineCount', { count: output.split('\n').filter(Boolean).length })} · {formatBytes(output)}
              </span>
            </div>
            <textarea
              className="text-input output"
              value={output}
              readOnly
              placeholder={t('log.outputPlaceholder')}
              aria-label={t('log.redactedPreview')}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              data-gramm="false"
            />
          </div>

          <aside className="side-panel">
            <div className="panel-heading">
              <h2>
                {t('log.findingsTitle')}{' '}
                <small className="muted">{t('log.itemCount', { count: findings.length })}</small>
              </h2>
              <label className="toggle">
                {t('log.enabledOnly')}
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={showEnabledOnly}
                    onChange={(event) => setShowEnabledOnly(event.currentTarget.checked)}
                  />
                  <span />
                </span>
              </label>
            </div>
            {findings.length > 0 ? (
              <div className="stats" style={{ marginBottom: '0.75rem' }}>
                <span className="risk-pill high">{t('log.highRisk', { count: stats.high })}</span>
                <span className="risk-pill medium">{t('log.mediumRisk', { count: stats.medium })}</span>
                <span className="risk-pill low">{t('log.lowRisk', { count: stats.low })}</span>
              </div>
            ) : null}
            <FindingList findings={visibleFindings} onToggle={handleToggleFinding} />
          </aside>
        </div>

        <div className="workbench-footnote">
          <span>{t('log.warningReview')}</span>
          {findings.length > 0 ? (
            <span>
              {t('log.enabledReplacements')}: <strong>{enabledFindings.length}</strong> / {findings.length} · {scanMs} ms
            </span>
          ) : null}
        </div>
      </section>
    </>
  )
}
