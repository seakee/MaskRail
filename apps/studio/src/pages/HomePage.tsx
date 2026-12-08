import type { ReactNode } from 'react'
import { Link } from '../components/AppLink'
import { getOfficialSiteUrl } from '../config'
import { useI18n, type MessageKey } from '../i18n'

type ToolCard = {
  href: string
  titleKey: MessageKey
  descriptionKey: MessageKey
  icon: ReactNode
}

const toolCards: readonly ToolCard[] = [
  {
    href: '/log-sanitizer',
    titleKey: 'nav.log',
    descriptionKey: 'home.tool.log.description',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="M8 13h8" />
        <path d="M8 17h5" />
      </svg>
    ),
  },
  {
    href: '/image-redactor',
    titleKey: 'nav.image',
    descriptionKey: 'home.tool.image.description',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9.5" r="1.5" />
        <path d="m21 16-5-5-4 4-2-2-7 7" />
      </svg>
    ),
  },
  {
    href: '/pdf-redactor',
    titleKey: 'nav.pdf',
    descriptionKey: 'home.tool.pdf.description',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <rect x="7.5" y="13" width="9" height="4.5" rx="0.8" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    href: '/rules',
    titleKey: 'nav.rules',
    descriptionKey: 'rules.description',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16" />
        <path d="M4 12h10" />
        <path d="M4 18h14" />
        <circle cx="17" cy="12" r="2" />
      </svg>
    ),
  },
]

const featureItems: ReadonlyArray<{ titleKey: MessageKey; bodyKey: MessageKey; icon: ReactNode }> = [
  {
    titleKey: 'home.strip.browser.title',
    bodyKey: 'home.strip.browser.body',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="14" rx="2" />
        <path d="M8 20h8" />
        <path d="M12 18v2" />
      </svg>
    ),
  },
  {
    titleKey: 'home.strip.noUpload.title',
    bodyKey: 'home.strip.noUpload.body',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
  {
    titleKey: 'home.strip.offline.title',
    bodyKey: 'home.strip.offline.body',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2v4" />
        <path d="m4.93 4.93 2.83 2.83" />
        <path d="M2 12h4" />
        <path d="M18 12h4" />
        <path d="m16.24 7.76 2.83-2.83" />
        <circle cx="12" cy="14" r="4" />
      </svg>
    ),
  },
]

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
  const { locale, t } = useI18n()
  const officialSiteHref = getOfficialSiteUrl(locale)
  return (
    <>
      <section className="home-hero">
        <div>
          <p className="eyebrow">{t('home.eyebrow')}</p>
          <h1>{t('home.title')}</h1>
          <p className="lead">{t('home.description')}</p>
          <div className="header-actions">
            <Link href="/log-sanitizer" className="button primary">
              {t('home.cta.log')}
            </Link>
            <Link href="/image-redactor" className="button">
              {t('nav.image')}
            </Link>
            <Link href="/pdf-redactor" className="button">
              {t('nav.pdf')}
            </Link>
            {officialSiteHref ? (
              <a
                href={officialSiteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="button"
              >
                {t('nav.officialSite')} ↗
              </a>
            ) : null}
          </div>
        </div>

        <div className="home-preview-card" aria-label={t('home.previewAria')}>
          <div className="home-preview-bar">
            <strong>maskrail-core · local preview</strong>
            <span className="local-inline-badge">
              <span className="local-dot" aria-hidden="true" />
              {t('home.localMode')}
            </span>
          </div>
          <div className="home-preview-diff">
            <div className="home-preview-pane">
              <span className="home-preview-pane-label">{t('home.previewBefore')}</span>
              <pre>{`api_key = "sk-demo-9f4a2c..."
host = "192.168.1.10"
email = "alice@example.com"`}</pre>
            </div>
            <div className="home-preview-arrow" aria-hidden="true">
              →
            </div>
            <div className="home-preview-pane sanitized">
              <span className="home-preview-pane-label">{t('home.previewAfter')}</span>
              <pre>{`api_key = "[REDACTED_API_KEY]"
host = "[REDACTED_IP]"
email = "[REDACTED_EMAIL]"`}</pre>
            </div>
          </div>
        </div>
      </section>

      <section className="home-tools-section">
        <div className="home-section-head">
          <h2>{t('home.why.title')}</h2>
          <p className="muted">{t('home.why.device.body')}</p>
        </div>

        <div className="tool-grid">
          {toolCards.map((tool) => (
            <Link key={tool.href} href={tool.href} className="tool-card">
              <div>
                <div className="tool-card-top">
                  <span className="icon-box">{tool.icon}</span>
                  <span className="tool-card-arrow" aria-hidden="true">
                    →
                  </span>
                </div>
                <h2 style={{ marginTop: '0.75rem' }}>{t(tool.titleKey)}</h2>
                <p>{t(tool.descriptionKey)}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="feature-strip">
        {featureItems.map((item) => (
          <div key={item.titleKey} className="feature-item">
            <span className="icon-box">{item.icon}</span>
            <span>
              <strong>{t(item.titleKey)}</strong>
              <small>{t(item.bodyKey)}</small>
            </span>
          </div>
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
        </div>
      </section>
    </>
  )
}
