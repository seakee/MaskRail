import { Link } from '../components/AppLink'
import { useI18n } from '../i18n'

export function LocalProcessingPage() {
  const { t } = useI18n()

  return (
    <>
      <section className="local-hero">
        <div>
          <p className="eyebrow">{t('local.breadcrumb')}</p>
          <h1>{t('local.title')}</h1>
          <p className="lead">{t('local.description')}</p>
        </div>
        <article className="panel" style={{ display: 'flex', alignItems: 'center', gap: '1.4rem', padding: '2rem' }}>
          <span className="icon-box" style={{ width: 92, height: 92, fontSize: 46 }}>
            ✓
          </span>
          <span>
            <h2>{t('local.heroCard.title')}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {t('local.heroCard.body')}
            </p>
          </span>
        </article>
      </section>

      <section className="feature-strip">
        {([
          ['⌘', 'local.strip.logs.title', 'local.strip.logs.body'],
          ['☁', 'local.strip.noUpload.title', 'local.strip.noUpload.body'],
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

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2>{t('local.flow.title')}</h2>
        <div className="local-flow">
          {([
            ['local.flow.import.title', 'local.flow.import.body', 'local.flow.import.sample'],
            ['local.flow.browser.title', 'local.flow.browser.body', 'local.flow.browser.sample'],
            ['local.flow.result.title', 'local.flow.result.body', 'local.flow.result.sample'],
            ['local.flow.export.title', 'local.flow.export.body', 'local.flow.export.sample'],
          ] as const).map(([titleKey, bodyKey, sampleKey], index) => (
            <article key={titleKey} className="card flow-step">
              <span className="flow-number">{index + 1}</span>
              <h3>{t(titleKey)}</h3>
              <p className="muted">{t(bodyKey)}</p>
              <pre className="code-view" style={{ minHeight: 105 }}>
                {t(sampleKey)}
              </pre>
            </article>
          ))}
        </div>
      </section>

      <section className="docs-grid local-log-example" style={{ marginTop: '1rem' }}>
        <article className="card">
          <span className="icon-box">LOG</span>
          <h2>{t('local.logs.title')}</h2>
          <p>{t('local.logs.body')}</p>
          <pre className="code-view dark">{`INFO User login
DEBUG API request
	api_key=[sample_secret];
ip=192.168.1.10
email=alice@example.com`}</pre>
        </article>
      </section>

      <section className="docs-grid" style={{ marginTop: '1rem' }}>
        <article className="card">
          <span className="icon-box green">☁</span>
          <h2>{t('local.offline.title')}</h2>
          <p>{t('local.offline.body')}</p>
          <div className="badge">{t('local.offline.badge')}</div>
        </article>
        <article className="card">
          <span className="icon-box">▱</span>
          <h2>{t('local.selfHost.cardTitle')}</h2>
          <p>{t('local.selfHost.cardBody')}</p>
          <pre className="code-view">{`pnpm install
pnpm build
# deploy apps/studio/dist/ to your static host`}</pre>
        </article>
        <article className="card">
          <span className="icon-box purple">◎</span>
          <h2>{t('local.network.title')}</h2>
          <p>{t('local.network.body')}</p>
          <table className="result-table">
            <tbody>
              <tr><td>GET</td><td>/app.js</td><td>{t('local.network.no')}</td></tr>
              <tr><td>GET</td><td>/assets/*</td><td>{t('local.network.no')}</td></tr>
              <tr><td>GET</td><td>/version.json</td><td>{t('local.network.no')}</td></tr>
            </tbody>
          </table>
        </article>
      </section>

      <section className="docs-grid" style={{ marginTop: '1rem' }}>
        <article className="card">
          <h2>{t('local.noCollect.title')}</h2>
          <div className="grid cards">
            {(['local.noCollect.logs', 'local.noCollect.fileNames', 'local.noCollect.rawOutputs'] as const).map((key) => (
              <p key={key} className="success">✓ {t(key)}</p>
            ))}
          </div>
        </article>
        <article className="card docs-grid-span-2">
          <h2>{t('local.learn.title')}</h2>
          <div className="grid cards">
            <Link href="/privacy" className="card">
              <strong>{t('local.learn.privacyTitle')}</strong>
              <p>{t('local.learn.privacyBody')}</p>
            </Link>
            <Link href="/security" className="card">
              <strong>{t('local.learn.securityTitle')}</strong>
              <p>{t('local.learn.securityBody')}</p>
            </Link>
            <Link href="/self-hosting" className="card">
              <strong>{t('local.learn.selfHostTitle')}</strong>
              <p>{t('local.learn.selfHostBody')}</p>
            </Link>
          </div>
        </article>
      </section>
    </>
  )
}
