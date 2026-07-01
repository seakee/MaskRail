import { Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from './components/AppLink'
import { githubUrl, stripBasePath } from './config'
import { supportedLocales, useI18n, type Locale, type MessageKey } from './i18n'
import { routes } from './routes'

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
  es: 'app.language.es',
  ja: 'app.language.ja',
  de: 'app.language.de',
  'pt-BR': 'app.language.ptBR',
}

const shellLabels: Record<Locale, { tools: string; docs: string; start: string; github: string; star: string }> = {
  en: {
    tools: 'Tools',
    docs: 'Docs',
    start: 'Start redacting',
    github: 'GitHub',
    star: 'Star',
  },
  'zh-CN': {
    tools: '工具',
    docs: '文档',
    start: '开始脱敏',
    github: 'GitHub',
    star: 'Star',
  },
  es: {
    tools: 'Herramientas',
    docs: 'Docs',
    start: 'Empezar',
    github: 'GitHub',
    star: 'Star',
  },
  ja: {
    tools: 'ツール',
    docs: 'ドキュメント',
    start: '秘匿化を開始',
    github: 'GitHub',
    star: 'Star',
  },
  de: {
    tools: 'Tools',
    docs: 'Docs',
    start: 'Starten',
    github: 'GitHub',
    star: 'Star',
  },
  'pt-BR': {
    tools: 'Ferramentas',
    docs: 'Docs',
    start: 'Começar',
    github: 'GitHub',
    star: 'Star',
  },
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

function App() {
  const { locale, setLocale, t } = useI18n()
  const [path, setPath] = useState(() => normalizePath(window.location.pathname))

  useEffect(() => {
    const onPopState = () => setPath(normalizePath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const route = useMemo(() => routes.find((item) => item.path === path) ?? routes[0], [path])

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = t(route.titleKey)
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (meta) {
      meta.content = t(route.descriptionKey)
    }
  }, [locale, route, t])

  const Page = route.component
  const labels = shellLabels[locale]
  const currentYear = new Date().getFullYear()

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand">
            <span className="brand-mark">MR</span>
            <span className="brand-copy">
              <strong>MaskRail</strong>
              <small>Browser-local redaction</small>
            </span>
          </Link>
          <nav aria-label={t('nav.primary')} className="site-nav">
            <Link href="/" className={path === '/' ? 'active' : undefined}>
              {t('nav.home')}
            </Link>
            <Link href="/log-sanitizer" className={toolPaths.includes(path) ? 'active' : undefined}>
              {labels.tools}
            </Link>
            <Link href="/docs" className={docPaths.includes(path) ? 'active' : undefined}>
              {labels.docs}
            </Link>
            <Link href="/privacy" className={path === '/privacy' ? 'active' : undefined}>
              {t('nav.privacy')}
            </Link>
            {githubUrl ? <a href={githubUrl}>{labels.github}</a> : null}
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
              {labels.start}
            </Link>
          </div>
        </div>
      </header>
      <main>
        <Suspense fallback={<div className="panel">{t('app.loading')}</div>}>
          <Page />
        </Suspense>
      </main>
      <footer className="site-footer">
        <div className="footer-brand">
          <span className="brand-mark">MR</span>
          <span>
            <strong>MaskRail</strong>
            <small>Browser-local redaction</small>
            <small>© {currentYear} MaskRail. All rights reserved.</small>
          </span>
        </div>
        <div className="footer-links">
          <Link href="/docs">Docs</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/security">Security</Link>
          <Link href="/self-hosting">Self-hosting</Link>
          <Link href="/how-local-processing-works">How local processing works</Link>
        </div>
        {githubUrl ? (
          <div className="footer-social">
            <a className="button compact" href={githubUrl}>
              {labels.github}
            </a>
            <a className="button compact" href={githubUrl}>
              {labels.star}
            </a>
          </div>
        ) : null}
      </footer>
    </div>
  )
}

export default App
