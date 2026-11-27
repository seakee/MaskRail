import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { FindingList } from '../components/FindingList'
import { LocalOnlyNotice } from '../components/LocalOnlyNotice'
import { PageHeader } from '../components/PageHeader'
import { useLogSanitizer } from '../features/log-sanitizer/useLogSanitizer'
import { useI18n } from '../i18n'
import { rulePacks } from '@maskrail/rules'
import { copyToClipboard } from '../utils/clipboard'
import { downloadText } from '../utils/download'
import { LocalTextFileError, readLocalTextFile } from '../utils/localTextFile'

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

function countByRisk(findings: ReturnType<typeof useLogSanitizer>['findings']) {
  return findings.reduce(
    (acc, finding) => {
      acc[finding.risk] += 1
      return acc
    },
    { high: 0, medium: 0, low: 0 },
  )
}

function formatBytes(value: string) {
  return `${Math.max(0.1, value.length / 1024).toFixed(1)} KB`
}

export function LogSanitizerPage() {
  const { t } = useI18n()
  const sanitizer = useLogSanitizer()
  const [copied, setCopied] = useState(false)
  const [showEnabledOnly, setShowEnabledOnly] = useState(false)
  const [scanMs, setScanMs] = useState(0)
  const [clearPending, setClearPending] = useState(false)
  const [fileStatus, setFileStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const stats = useMemo(() => countByRisk(sanitizer.findings), [sanitizer.findings])
  const enabledFindings = sanitizer.findings.filter((finding) => finding.enabled)
  const visibleFindings = showEnabledOnly ? enabledFindings : sanitizer.findings
  const categories = new Set(sanitizer.findings.map((finding) => finding.category)).size

  useEffect(() => {
    if (!clearPending) {
      return
    }
    const timeout = window.setTimeout(() => setClearPending(false), 4000)
    return () => window.clearTimeout(timeout)
  }, [clearPending])

  function scanValue(value = sanitizer.input) {
    const start = performance.now()
    sanitizer.scan(value)
    setScanMs(Math.max(1, Math.round(performance.now() - start)))
  }

  function scan() {
    scanValue()
  }

  function redact() {
    sanitizer.redact()
  }

  async function copyMarkdown() {
    const value = sanitizer.output || sanitizer.redactForExport().output
    await copyToClipboard(`\`\`\`txt\n${value}\n\`\`\``)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  function loadSample() {
    sanitizer.setInput(sampleLog)
    scanValue(sampleLog)
    setFileStatus(null)
    setClearPending(false)
  }

  async function importLocalFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) {
      return
    }

    try {
      const result = await readLocalTextFile(file)
      sanitizer.setInput(result.text)
      scanValue(result.text)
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
    if (!sanitizer.input && !sanitizer.output) {
      sanitizer.clear()
      return
    }
    if (!clearPending) {
      setClearPending(true)
      return
    }
    sanitizer.clear()
    setClearPending(false)
    setFileStatus(null)
    setScanMs(0)
  }

  return (
    <>
      <PageHeader eyebrow={t('log.eyebrow')} title={t('log.title')} description={t('log.description')} />
      <LocalOnlyNotice />

      <section className="panel flush">
        <div className="toolbar-row">
          <strong>{t('log.rulePacks')}</strong>
          <div className="pill-row">
            {rulePacks.slice(0, 5).map((pack) => (
              <label key={pack.id} className="toggle badge">
                <input
                  type="checkbox"
                  checked={sanitizer.enabledPackIds.includes(pack.id)}
                  onChange={(event) => sanitizer.togglePack(pack.id, event.currentTarget.checked)}
                />
                {pack.name}
              </label>
            ))}
          </div>
          <details className="rule-pack-box">
            <summary className="button">{t('log.moreRulePacks')}</summary>
            <div className="checkbox-grid">
              {rulePacks.slice(5).map((pack) => (
                <label key={pack.id} className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={sanitizer.enabledPackIds.includes(pack.id)}
                    onChange={(event) => sanitizer.togglePack(pack.id, event.currentTarget.checked)}
                  />
                  <span>
                    <strong>{pack.name}</strong>
                    <small>{pack.description}</small>
                  </span>
                </label>
              ))}
            </div>
          </details>
          <div className="button-row" style={{ marginLeft: 'auto' }}>
            <button className="button" onClick={loadSample}>
              {t('log.importSample')}
            </button>
            <button className="button primary" onClick={scan} disabled={!sanitizer.input}>
              🔍 {t('log.scan')}
            </button>
            <button className="button primary" onClick={redact} disabled={sanitizer.findings.length === 0}>
              ✨ {t('log.oneClickRedact')}
            </button>
          </div>
        </div>
        <div className="toolbar-row" style={{ justifyContent: 'flex-end' }}>
          <button className="button" onClick={copyMarkdown} disabled={!sanitizer.input}>
            {copied ? t('common.copied') : t('common.copyMarkdown')}
          </button>
          <button
            className="button"
            onClick={() => downloadText(sanitizer.output || sanitizer.redactForExport().output, 'maskrail-redacted.txt')}
            disabled={!sanitizer.input}
          >
            {t('log.downloadTxt')}
          </button>
          <button
            className="button"
            onClick={() =>
              downloadText(
                `\`\`\`txt\n${sanitizer.output || sanitizer.redactForExport().output}\n\`\`\``,
                'maskrail-redacted.md',
                'text/markdown;charset=utf-8',
              )
            }
            disabled={!sanitizer.input}
          >
            {t('log.downloadMd')}
          </button>
          {clearPending ? (
            <button className="button" onClick={() => setClearPending(false)}>
              {t('log.cancelClear')}
            </button>
          ) : null}
          <button className="button danger" onClick={requestClear}>
            {clearPending ? t('log.confirmClear') : t('common.clear')}
          </button>
        </div>
      </section>

      {fileStatus ? (
        <p className={`notice file-status ${fileStatus.kind}`} role={fileStatus.kind === 'error' ? 'alert' : 'status'}>
          {fileStatus.message}
        </p>
      ) : null}

      <section className="workspace three-column">
        <div className="code-panel">
          <div className="code-panel-header danger">
            <span>{t('log.originalLogs')}</span>
            <button className="link-button" onClick={() => fileInputRef.current?.click()}>
              ⇧ {t('log.importFromFile')}
            </button>
            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              accept=".env,.json,.log,.md,.toml,.txt,.yaml,.yml,application/json,text/plain"
              aria-label={t('log.fileInputLabel')}
              onChange={importLocalFile}
            />
          </div>
          <textarea
            className="text-input"
            value={sanitizer.input}
            onChange={(event) => {
              sanitizer.setInput(event.currentTarget.value)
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
          <div className="code-panel-header">
            <span>{t('log.lineCount', { count: sanitizer.input.split('\n').filter(Boolean).length })}</span>
            <span>{formatBytes(sanitizer.input)}</span>
          </div>
        </div>

        <div className="code-panel">
          <div className="code-panel-header success">
            <span>{t('log.redactedPreview')}</span>
            <button className="link-button" onClick={() => void copyToClipboard(sanitizer.output)} disabled={!sanitizer.output}>
              {t('log.copyPreview')}
            </button>
          </div>
          <textarea
            className="text-input output"
            value={sanitizer.output}
            readOnly
            placeholder={t('log.outputPlaceholder')}
            aria-label={t('log.redactedPreview')}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            data-gramm="false"
          />
          <div className="code-panel-header">
            <span>{t('log.lineCount', { count: sanitizer.output.split('\n').filter(Boolean).length })}</span>
            <span>{formatBytes(sanitizer.output)}</span>
          </div>
        </div>

        <aside className="panel side-panel">
          <div className="panel-heading">
            <h2>{t('log.findingsTitle')} <small className="muted">{t('log.itemCount', { count: sanitizer.findings.length })}</small></h2>
            <label className="toggle">
              {t('log.enabledOnly')}
              <span className="switch">
                <input type="checkbox" checked={showEnabledOnly} onChange={(event) => setShowEnabledOnly(event.currentTarget.checked)} />
                <span />
              </span>
            </label>
          </div>
          <div className="stats" style={{ marginBottom: '0.85rem' }}>
            <span className="risk-pill high">{t('log.highRisk', { count: stats.high })}</span>
            <span className="risk-pill medium">{t('log.mediumRisk', { count: stats.medium })}</span>
            <span className="risk-pill low">{t('log.lowRisk', { count: stats.low })}</span>
          </div>
          <FindingList findings={visibleFindings} onToggle={sanitizer.toggleFinding} />
        </aside>
      </section>

      <section className="stat-grid" style={{ marginTop: '1rem' }}>
        <article className="stat-card">
          <span className="icon-box">♢</span>
          <span>
            <small className="muted">{t('log.totalFindings')}</small>
            <strong>{sanitizer.findings.length}</strong>
          </span>
        </article>
        <article className="stat-card">
          <span className="icon-box green">✓</span>
          <span>
            <small className="muted">{t('log.enabledReplacements')}</small>
            <strong>{enabledFindings.length}</strong>
          </span>
        </article>
        <article className="stat-card">
          <span className="icon-box purple">◷</span>
          <span>
            <small className="muted">{t('log.scanDuration')}</small>
            <strong>{scanMs || 0} ms</strong>
          </span>
        </article>
        <article className="stat-card">
          <span className="icon-box orange">▦</span>
          <span>
            <small className="muted">{t('log.detectedCategories')}</small>
            <strong>{categories}</strong>
          </span>
        </article>
      </section>

      <aside className="notice warning" style={{ marginTop: '1rem' }}>
        ⚠ {t('log.warningReview')}
      </aside>
    </>
  )
}
