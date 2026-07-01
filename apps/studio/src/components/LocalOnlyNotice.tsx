import type { ReactNode } from 'react'
import { useI18n } from '../i18n'

export function LocalOnlyNotice({ children }: { children?: ReactNode }) {
  const { t } = useI18n()

  return (
    <aside className="notice local-only">
      <strong>{t('common.localProcessingLabel')}</strong> {children ?? t('common.localProcessingDefault')}
    </aside>
  )
}
