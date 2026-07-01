import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { messages, supportedLocales, type Locale, type MessageKey } from './messages'

export { messages, supportedLocales, type Locale, type MessageKey } from './messages'

type I18nValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, params?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nValue | null>(null)

function normalizeLanguage(language: string): Locale | null {
  const normalized = language.trim().toLowerCase().replace(/_/g, '-')
  if (normalized === 'zh-cn' || normalized === 'zh-hans' || normalized.startsWith('zh-hans-') || normalized.startsWith('zh-cn-')) {
    return 'zh-CN'
  }
  if (normalized.startsWith('zh')) {
    return 'zh-CN'
  }
  if (normalized === 'en' || normalized.startsWith('en-')) {
    return 'en'
  }
  if (normalized === 'es' || normalized.startsWith('es-')) {
    return 'es'
  }
  if (normalized === 'ja' || normalized.startsWith('ja-')) {
    return 'ja'
  }
  if (normalized === 'de' || normalized.startsWith('de-')) {
    return 'de'
  }
  if (normalized === 'pt' || normalized.startsWith('pt-')) {
    return 'pt-BR'
  }
  return null
}

export function detectLocale(languages = typeof navigator === 'undefined' ? [] : navigator.languages): Locale {
  for (const language of languages) {
    const locale = normalizeLanguage(language)
    if (locale && supportedLocales.includes(locale)) {
      return locale
    }
  }
  return 'en'
}

export function getLocaleFromSearch(search: string): Locale | null {
  const locale = new URLSearchParams(search).get('lang')
  if (!locale) {
    return null
  }
  const normalizedLocale = normalizeLanguage(locale)
  return normalizedLocale && supportedLocales.includes(normalizedLocale) ? normalizedLocale : null
}

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') {
    return detectLocale()
  }
  return getLocaleFromSearch(window.location.search) ?? detectLocale()
}

function writeLocaleToUrl(locale: Locale) {
  if (typeof window === 'undefined') {
    return
  }
  const url = new URL(window.location.href)
  url.searchParams.set('lang', locale)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

function interpolate(value: string, params?: Record<string, string | number>) {
  if (!params) {
    return value
  }
  return value.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key) => String(params[key] ?? match))
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale())

  useEffect(() => {
    const onPopState = () => setLocaleState(detectInitialLocale())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale)
    writeLocaleToUrl(nextLocale)
  }, [])

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => interpolate(messages[locale][key] ?? messages.en[key], params),
    }),
    [locale, setLocale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const value = useContext(I18nContext)
  if (!value) {
    throw new Error('useI18n must be used inside I18nProvider')
  }
  return value
}
