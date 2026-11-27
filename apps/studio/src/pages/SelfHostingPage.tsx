import { PageHeader } from '../components/PageHeader'
import { useI18n } from '../i18n'

export function SelfHostingPage() {
  const { t } = useI18n()

  return (
    <>
      <PageHeader
        eyebrow={t('selfHosting.eyebrow')}
        title={t('selfHosting.title')}
        description={t('selfHosting.description')}
      />
      <section className="content-card">
        <h2>{t('selfHosting.commands')}</h2>
        <pre>
          <code>{`corepack enable
pnpm install
pnpm dev
pnpm build`}</code>
        </pre>
        <p>{t('selfHosting.deploy')}</p>
        <p>{t('selfHosting.basePath')}</p>
        <p>{t('selfHosting.cache')}</p>
      </section>
    </>
  )
}
