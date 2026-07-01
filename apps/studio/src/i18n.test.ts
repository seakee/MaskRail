import { describe, expect, it } from 'vitest'
import { detectLocale, getLocaleFromSearch, messages, supportedLocales } from './i18n'

describe('browser locale detection', () => {
  it('matches Simplified Chinese browser languages', () => {
    expect(detectLocale(['zh-CN', 'en-US'])).toBe('zh-CN')
    expect(detectLocale(['zh-Hans'])).toBe('zh-CN')
  })

  it('falls back to Chinese for other zh variants', () => {
    expect(detectLocale(['zh-HK', 'en-US'])).toBe('zh-CN')
    expect(detectLocale(['zh-TW'])).toBe('zh-CN')
  })

  it('matches English browser languages', () => {
    expect(detectLocale(['en-US', 'zh-CN'])).toBe('en')
    expect(detectLocale(['en-GB'])).toBe('en')
  })

  it('matches additional supported browser languages', () => {
    expect(detectLocale(['es-ES', 'en-US'])).toBe('es')
    expect(detectLocale(['ja-JP', 'en-US'])).toBe('ja')
    expect(detectLocale(['de-DE', 'en-US'])).toBe('de')
    expect(detectLocale(['pt-BR', 'en-US'])).toBe('pt-BR')
    expect(detectLocale(['pt-PT', 'en-US'])).toBe('pt-BR')
  })

  it('falls back to English for unsupported languages', () => {
    expect(detectLocale(['fr-FR'])).toBe('en')
    expect(detectLocale([])).toBe('en')
  })
})

describe('manual locale URL override', () => {
  it('reads supported locale overrides from search params', () => {
    expect(getLocaleFromSearch('?lang=en')).toBe('en')
    expect(getLocaleFromSearch('?lang=zh-CN')).toBe('zh-CN')
    expect(getLocaleFromSearch('?lang=es')).toBe('es')
    expect(getLocaleFromSearch('?lang=ja')).toBe('ja')
    expect(getLocaleFromSearch('?lang=de')).toBe('de')
    expect(getLocaleFromSearch('?lang=pt-BR')).toBe('pt-BR')
  })

  it('normalizes supported locale aliases from search params', () => {
    expect(getLocaleFromSearch('?lang=en-US')).toBe('en')
    expect(getLocaleFromSearch('?lang=zh-Hans')).toBe('zh-CN')
    expect(getLocaleFromSearch('?lang=es-MX')).toBe('es')
    expect(getLocaleFromSearch('?lang=ja-JP')).toBe('ja')
    expect(getLocaleFromSearch('?lang=de-AT')).toBe('de')
    expect(getLocaleFromSearch('?lang=pt_BR')).toBe('pt-BR')
    expect(getLocaleFromSearch('?lang=pt-PT')).toBe('pt-BR')
  })

  it('ignores missing or unsupported locale overrides', () => {
    expect(getLocaleFromSearch('')).toBeNull()
    expect(getLocaleFromSearch('?lang=fr-FR')).toBeNull()
  })
})

describe('translation catalog integrity', () => {
  it('keeps all supported locale catalogs in sync', () => {
    const englishKeys = Object.keys(messages.en).sort()

    for (const locale of supportedLocales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(englishKeys)
    }
  })
})
