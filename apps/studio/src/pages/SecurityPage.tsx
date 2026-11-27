import { PageHeader } from '../components/PageHeader'
import { githubUrl } from '../config'
import { useI18n } from '../i18n'

export function SecurityPage() {
  const { t } = useI18n()

  return (
    <>
      <PageHeader
        eyebrow={t('security.eyebrow')}
        title={t('security.title')}
        description={t('security.description')}
      />
      <section className="content-card">
        <h2>{t('security.caveats')}</h2>
        <ul>
          <li>{t('security.rulesMiss')}</li>
          <li>{t('security.report')}</li>
          <li>{t('security.privateReport')}</li>
        </ul>
        {githubUrl ? (
          <a className="button" href={`${githubUrl}/security/advisories/new`}>
            {t('security.privateReportLink')}
          </a>
        ) : null}
      </section>
    </>
  )
}
