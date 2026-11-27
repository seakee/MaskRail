import { LocalOnlyNotice } from '../components/LocalOnlyNotice'
import { PageHeader } from '../components/PageHeader'
import { useI18n } from '../i18n'

export function PrivacyPage() {
  const { t } = useI18n()

  return (
    <>
      <PageHeader
        eyebrow={t('privacy.eyebrow')}
        title={t('privacy.title')}
        description={t('privacy.description')}
      />
      <LocalOnlyNotice />
      <section className="content-card">
        <h2>{t('privacy.commitments')}</h2>
        <ul>
          <li>{t('privacy.logs')}</li>
          <li>{t('privacy.noUpload')}</li>
          <li>{t('privacy.noLogin')}</li>
          <li>{t('privacy.noLocalStorage')}</li>
          <li>{t('privacy.browserTools')}</li>
          <li>{t('privacy.cache')}</li>
          <li>{t('privacy.verify')}</li>
        </ul>
      </section>
    </>
  )
}
