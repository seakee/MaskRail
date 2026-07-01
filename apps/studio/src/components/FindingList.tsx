import type { Finding, RiskLevel } from '@maskrail/core'
import { useI18n, type MessageKey } from '../i18n'

const riskLabelKeys: Record<RiskLevel, MessageKey> = {
  high: 'common.high',
  medium: 'common.medium',
  low: 'common.low',
}

export function FindingList({
  findings,
  onToggle,
}: {
  findings: Finding[]
  onToggle: (id: string, enabled: boolean) => void
}) {
  const { t } = useI18n()

  if (findings.length === 0) {
    return <p className="muted">{t('common.noFindings')}</p>
  }

  return (
    <div className="finding-list">
      {findings.map((finding) => (
        <article key={finding.id} className={`finding-card risk-${finding.risk}`}>
          <div>
            <div className="finding-title">
              <span>{finding.ruleName}</span>
              <span className={`risk-pill ${finding.risk}`}>{t(riskLabelKeys[finding.risk])}</span>
            </div>
            <p className="muted">
              {finding.category} · {finding.maskedPreview} → {finding.replacement}
            </p>
          </div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={finding.enabled}
              onChange={(event) => onToggle(finding.id, event.currentTarget.checked)}
            />
            {t('common.enabled')}
          </label>
        </article>
      ))}
    </div>
  )
}
