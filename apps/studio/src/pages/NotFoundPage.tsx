import { Link } from '../components/AppLink'
import { PageHeader } from '../components/PageHeader'
import { useI18n } from '../i18n'

export function NotFoundPage() {
  const { t } = useI18n()

  return (
    <>
      <PageHeader
        eyebrow={t('notFound.eyebrow')}
        title={t('notFound.title')}
        description={t('notFound.description')}
      />
      <Link href="/" className="button primary">
        {t('notFound.backHome')}
      </Link>
    </>
  )
}
