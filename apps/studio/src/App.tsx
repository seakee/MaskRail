import { Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from './components/AppLink'
import { githubUrl, stripBasePath, withBasePath } from './config'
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

const toolPaths = ['/log-sanitizer', '/rules']
const docPaths = [
  '/docs',
  '/docs/getting-started',
  '/docs/cli',
  '/docs/mcp',
  '/docs/rules',
  '/docs/github-pages',
  '/how-local-processing-works',
  '/self-hosting',
  '/security',
]

function setMetaContent(selector: string, content: string) {
  let meta = document.querySelector<HTMLMetaElement>(selector)
  if (!meta) {
    meta = document.createElement('meta')
    const property = selector.match(/meta\[property="([^"]+)"\]/)?.[1]
    const name = selector.match(/meta\[name="([^"]+)"\]/)?.[1]
    if (property) meta.setAttribute('property', property)
    if (name) meta.setAttribute('name', name)
    document.head.append(meta)
  }
  meta.content = content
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
  const currentYear = new Date().getFullYear()

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {t('app.skipToContent')}
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand">
            <span className="brand-mark">MR</span>
            <span className="brand-copy">
              <strong>MaskRail</strong>
              <small>{t('app.brandTagline')}</small>
            </span>
          </Link>
          <button
            type="button"
            className="menu-toggle button"
            aria-expanded={menuOpen}
            aria-controls="site-navigation"
            onClick={() => setMenuOpen((current) => !current)}
          >
            {t('app.menu')}
          </button>
          <div id="site-navigation" className={`header-navigation ${menuOpen ? 'open' : ''}`}>
            <nav aria-label={t('nav.primary')} className="site-nav">
              <Link href="/" className={path === '/' ? 'active' : undefined} aria-current={path === '/' ? 'page' : undefined}>
                {t('nav.home')}
              </Link>
              <Link
                href="/log-sanitizer"
                className={toolPaths.includes(path) ? 'active' : undefined}
                aria-current={path === '/log-sanitizer' ? 'page' : undefined}
              >
                {t('nav.tools')}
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
                className={path === '/privacy' ? 'active' : undefined}
                aria-current={path === '/privacy' ? 'page' : undefined}
              >
                {t('nav.privacy')}
              </Link>
              {githubUrl ? <a href={githubUrl}>{t('common.github')}</a> : null}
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
              <Link href="/log-sanitizer" className="button primary header-cta">
                {t('nav.start')}
              </Link>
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
        <div className="footer-brand">
          <span className="brand-mark">MR</span>
          <span>
            <strong>MaskRail</strong>
            <small>{t('app.brandTagline')}</small>
            <small>© {currentYear} MaskRail. All rights reserved.</small>
          </span>
        </div>
        <div className="footer-links">
          <Link href="/docs">{t('nav.docs')}</Link>
          <Link href="/privacy">{t('nav.privacy')}</Link>
          <Link href="/security">{t('nav.security')}</Link>
          <Link href="/self-hosting">{t('nav.selfHosting')}</Link>
          <Link href="/how-local-processing-works">{t('nav.localProcessing')}</Link>
        </div>
        {githubUrl ? (
          <div className="footer-social">
            <a className="button compact" href={githubUrl}>
              {t('common.github')}
            </a>
            <a className="button compact" href={githubUrl}>
              {t('common.star')}
            </a>
          </div>
        ) : null}
      </footer>
    </div>
  )
}

export default App
