import { Link } from '../components/AppLink'
import { githubUrl } from '../config'
import { useI18n, type MessageKey } from '../i18n'

const toolCards = [
  {
    icon: 'LOG',
    titleKey: 'nav.log',
    descriptionKey: 'home.tool.log.description',
    href: '/log-sanitizer',
  },
  {
    icon: 'RUL',
    titleKey: 'nav.rules',
    descriptionKey: 'rules.description',
    href: '/rules',
  },
] as const

const sensitiveTypeKeys = [
  'home.sensitive.apiKey',
  'home.sensitive.token',
  'home.sensitive.cookie',
  'home.sensitive.jwt',
  'home.sensitive.email',
  'home.sensitive.ip',
  'home.sensitive.path',
  'home.sensitive.webhook',
  'home.sensitive.databaseUrl',
] as const satisfies readonly MessageKey[]

export function HomePage() {
  const { t } = useI18n()

  return (
    <>
      <section className="home-dashboard">
        <div className="home-hero-copy">
          <p className="eyebrow">{t('home.eyebrow')}</p>
          <h1>{t('home.title')}</h1>
          <p className="lead">{t('home.description')}</p>
          <div className="header-actions">
            <Link href="/log-sanitizer" className="button primary">
              {t('home.cta.log')}
            </Link>
            {githubUrl ? (
              <a href={githubUrl} className="button">
                GitHub
              </a>
            ) : null}
          </div>
        </div>

        <div className="security-console compact">
          <div className="console-topbar">
            <strong>
              <span className="brand-mark">MR</span>
              MaskRail
            </strong>
            <span className="badge">{t('home.localMode')}</span>
          </div>

          <div className="console-body">
            <div className="mock-success compact">
              <div className="mock-success-icon">✓</div>
              <div>
                <h2>{t('home.mock.detectedTitle')}</h2>
                <p className="muted">{t('home.mock.detectedBody')}</p>
              </div>
            </div>

            <div className="mock-diff">
              <pre>{`api_key = "[sample_secret]"
	host = "192.168.1.10"
	email = "alice@example.com"`}</pre>
              <div className="diff-arrow">{t('home.diffArrow')}</div>
              <pre>{`api_key = "[REDACTED_API_KEY]"
host = "[REDACTED_IP]"
email = "[REDACTED_EMAIL]"`}</pre>
            </div>
          </div>
        </div>
      </section>

      <section className="feature-strip compact">
        {([
          ['CPU', 'home.strip.browser.title', 'home.strip.browser.body'],
          ['0UP', 'home.strip.noUpload.title', 'home.strip.noUpload.body'],
          ['OFF', 'home.strip.offline.title', 'home.strip.offline.body'],
        ] as const).map(([icon, titleKey, bodyKey]) => (
          <div key={titleKey} className="feature-item">
            <span className="icon-box">{icon}</span>
            <span>
              <strong>{t(titleKey)}</strong>
              <small>{t(bodyKey)}</small>
            </span>
          </div>
        ))}
      </section>

      <section className="home-section-heading">
        <div>
          <h2>{t('home.why.title')}</h2>
          <p className="muted">{t('home.why.device.body')}</p>
        </div>
      </section>

      <section className="tool-grid compact">
        {toolCards.map((tool) => (
          <Link key={tool.href} href={tool.href} className="card tool-card compact">
            <span className="icon-box">{tool.icon}</span>
            <div>
              <h2>{t(tool.titleKey)}</h2>
              <p>{t(tool.descriptionKey)}</p>
            </div>
            <span className="tool-card-arrow" aria-hidden="true">
              &gt;
            </span>
          </Link>
        ))}
      </section>

      <section className="home-sensitive-strip">
        <h2>{t('home.sensitive.title')}</h2>
        <div className="pill-row">
          {sensitiveTypeKeys.map((key) => (
            <span key={key} className="chip">
              {t(key)}
            </span>
          ))}
          <span className="chip" style={{ minWidth: '10rem', borderStyle: 'dashed' }}>
            {t('home.sensitive.more')}
          </span>
        </div>
      </section>
    </>
  )
}
