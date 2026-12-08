import { Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from './components/AppLink'
import { BrandMark } from './components/BrandMark'
import { getDocsSiteUrl, getOfficialSiteUrl, githubUrl, stripBasePath, withBasePath } from './config'
import { supportedLocales, useI18n, type Locale, type MessageKey } from './i18n'
import { notFoundRoute, routes } from './routes'
function normalizePath(pathname: string) {
  const appPath = stripBasePath(pathname)
  if (appPath.length > 1 && appPath.endsWith('/')) {
    return appPath.slice(0, -1)
  }
  return appPath
}

const languageLabelKeys: Record<Locale, MessageKey> = {
  en: 'app.language.en',
  'zh-CN': 'app.language.zhCN',
}

const docPaths = [
  '/docs',
  '/docs/getting-started',
  '/docs/cli',
  '/docs/mcp',
  '/docs/rules',
  '/docs/github-pages',
]

const trustPaths = ['/privacy', '/security', '/self-hosting', '/how-local-processing-works']

function setMetaContent(selector: string, content: string) {
  let meta = document.querySelector<HTMLMetaElement>(selector)
  if (!meta) {
    meta = document.createElement('meta')
    const match = selector.match(/\[(name|property)="([^"]+)"\]/)
    if (match) {
      meta.setAttribute(match[1], match[2])
    }
    document.head.append(meta)
  }
  meta.content = content
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  const next = current === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  try {
    window.localStorage.setItem('maskrail-studio-theme', next)
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function App() {
  const { locale, setLocale, t } = useI18n()
  const [path, setPath] = useState(() => normalizePath(window.location.pathname))
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onPopState = () => setPath(normalizePath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const route = useMemo(() => routes.find((item) => item.path === path) ?? notFoundRoute, [path])
  const routeExists = route !== notFoundRoute

  useEffect(() => {
    setMenuOpen(false)
  }, [path])

  useEffect(() => {
    document.documentElement.lang = locale
    const title = t(route.titleKey)
    const description = t(route.descriptionKey)
    document.title = title
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (meta) {
      meta.content = description
    }
    setMetaContent('meta[property="og:title"]', title)
    setMetaContent('meta[property="og:description"]', description)
    setMetaContent('meta[name="twitter:title"]', title)
    setMetaContent('meta[name="twitter:description"]', description)
    setMetaContent('meta[name="robots"]', routeExists ? 'index,follow' : 'noindex,follow')

    const canonicalPath = routeExists ? route.path : path
    const canonicalUrl = new URL(withBasePath(canonicalPath), window.location.origin).href
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.append(canonical)
    }
    canonical.href = canonicalUrl
    setMetaContent('meta[property="og:url"]', canonicalUrl)
  }, [locale, path, route, routeExists, t])

  const Page = route.component
  const officialSiteHref = getOfficialSiteUrl(locale)
  const docsOnlineHref = getDocsSiteUrl(locale)
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {t('app.skipToContent')}
      </a>

      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand">
            <BrandMark size={26} />
            <span className="brand-copy">
              <strong>MaskRail</strong>
              <small>{t('app.brandBadge')}</small>
            </span>
          </Link>

          <button
            type="button"
            className="menu-toggle button compact"
            aria-expanded={menuOpen}
            aria-controls="site-navigation"
            onClick={() => setMenuOpen((current) => !current)}
          >
            {t('app.menu')}
          </button>

          <div id="site-navigation" className={`header-navigation ${menuOpen ? 'open' : ''}`}>
            <nav aria-label={t('nav.primary')} className="site-nav">
              <Link
                href="/log-sanitizer"
                className={path === '/log-sanitizer' ? 'active' : undefined}
                aria-current={path === '/log-sanitizer' ? 'page' : undefined}
              >
                {t('nav.log')}
              </Link>
              <Link
                href="/image-redactor"
                className={path === '/image-redactor' ? 'active' : undefined}
                aria-current={path === '/image-redactor' ? 'page' : undefined}
              >
                {t('nav.image')}
              </Link>
              <Link
                href="/pdf-redactor"
                className={path === '/pdf-redactor' ? 'active' : undefined}
                aria-current={path === '/pdf-redactor' ? 'page' : undefined}
              >
                {t('nav.pdf')}
              </Link>
              <Link
                href="/rules"
                className={path === '/rules' ? 'active' : undefined}
                aria-current={path === '/rules' ? 'page' : undefined}
              >
                {t('nav.rules')}
              </Link>
              <Link
                href="/docs"
                className={docPaths.includes(path) ? 'active' : undefined}
                aria-current={path === '/docs' ? 'page' : undefined}
              >
                {t('nav.docs')}
              </Link>
              <Link
                href="/privacy"
                className={trustPaths.includes(path) ? 'active' : undefined}
                aria-current={path === '/privacy' ? 'page' : undefined}
              >
                {t('nav.privacy')}
              </Link>
            </nav>

            <div className="header-controls">
              <label className="language-switcher">
                <select
                  aria-label={t('app.language')}
                  value={locale}
                  onChange={(event) => setLocale(event.currentTarget.value as Locale)}
                >
                  {supportedLocales.map((item) => (
                    <option key={item} value={item}>
                      {t(languageLabelKeys[item])}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="icon-btn"
                aria-label={t('app.toggleTheme')}
                title={t('app.toggleTheme')}
                onClick={toggleTheme}
              >
                <svg
                  className="theme-icon-moon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
                </svg>
                <svg
                  className="theme-icon-sun"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4.2" />
                  <path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.55 1.55M17.52 17.52l1.55 1.55M2 12h2.2M19.8 12H22M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55" />
                </svg>
              </button>

              {githubUrl ? (
                <a
                  className="icon-btn"
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('common.github')}
                  title={t('common.github')}
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.25 10.25 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z" />
                  </svg>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <Suspense fallback={<div className="panel">{t('app.loading')}</div>}>
          <Page />
        </Suspense>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="footer-brand">
            <BrandMark size={20} />
            <strong>MaskRail</strong>
            <small>{t('app.footerNote')}</small>
          </div>

          <div className="footer-links">
            <Link href="/privacy">{t('nav.privacy')}</Link>
            <Link href="/security">{t('nav.security')}</Link>
            <Link href="/self-hosting">{t('nav.selfHosting')}</Link>
            <Link href="/how-local-processing-works">{t('nav.localProcessing')}</Link>
            {officialSiteHref || docsOnlineHref || githubUrl ? (
              <span className="footer-sep" aria-hidden="true">
                ·
              </span>
            ) : null}
            {officialSiteHref ? (
              <a
                className="footer-ext-link"
                href={officialSiteHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('nav.officialSite')}
                <span aria-hidden="true">↗</span>
              </a>
            ) : null}
            {docsOnlineHref ? (
              <a
                className="footer-ext-link"
                href={docsOnlineHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('nav.onlineDocs')}
                <span aria-hidden="true">↗</span>
              </a>
            ) : null}
            {githubUrl ? (
              <a
                className="footer-ext-link"
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('common.github')}
                <span aria-hidden="true">↗</span>
              </a>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
