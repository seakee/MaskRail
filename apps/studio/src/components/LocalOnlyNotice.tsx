import type { ReactNode } from 'react'
import { useI18n } from '../i18n'

export function LocalOnlyNotice({ children }: { children?: ReactNode }) {
  const { t } = useI18n()

  return (
    <aside className="notice local-only">
      <span className="local-dot" aria-hidden="true" />
      <span>
        <strong>{t('common.localProcessingLabel')}</strong> {children ?? t('common.localProcessingDefault')}
      </span>
    </aside>
  )
}
