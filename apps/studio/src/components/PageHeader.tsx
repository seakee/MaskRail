import type { ReactNode } from 'react'
import { useI18n } from '../i18n'

export function PageHeader({
  eyebrow,
  title,
  description,
  compact = false,
  showLocalBadge = false,
  children,
}: {
  eyebrow?: string
  title: string
  description: string
  compact?: boolean
  showLocalBadge?: boolean
  children?: ReactNode
}) {
  const { t } = useI18n()

  return (
    <section className={`page-header${compact ? ' compact' : ''}`}>
      <div className="page-header-main">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        <p className="lead">{description}</p>
      </div>
      {(showLocalBadge || children) ? (
        <div className="page-header-aside">
          {showLocalBadge ? (
            <span className="local-inline-badge" title={t('common.localProcessingDefault')}>
              <span className="local-dot" aria-hidden="true" />
              {t('common.localInlineBadge')}
            </span>
          ) : null}
          {children ? <div className="header-actions">{children}</div> : null}
        </div>
      ) : null}
    </section>
  )
}
