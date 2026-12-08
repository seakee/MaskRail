import { describe, expect, it } from 'vitest'
import {
  cnIdCardCheck,
  cnUsccCheck,
  getDefaultPackIdsForLocale,
  getRulesForLocale,
  ibanCheck,
  luhnCheck,
  resolveLocaleRegions,
  ukNinoCheck,
  usSsnCheck,
} from './index.js'
import { scanText } from '@maskrail/core'

describe('mathematical PII validators & locale pack resolution', () => {
  it('validates GB 11643-1999 China resident ID cards and rejects invalid dates or check digits', () => {
    expect(cnIdCardCheck('110101199003074514')).toBe(true)
    expect(cnIdCardCheck('11010119900307451X')).toBe(false)
    expect(cnIdCardCheck('110101199002304514')).toBe(false) // Feb 30
    expect(cnIdCardCheck('990101199003074514')).toBe(false) // invalid province
  })

  it('validates GB 32100-2015 China USCC and rejects bad check digits', () => {
    expect(cnUsccCheck('91350100M000100Y43')).toBe(true)
    expect(cnUsccCheck('91350100M000100Y44')).toBe(false)
    expect(cnUsccCheck('91350100I000100Y43')).toBe(false) // disallowed I
  })

  it('validates ISO 13616 IBAN length and MOD-97 checksum', () => {
    expect(ibanCheck('DE89 3704 0044 0532 0130 00')).toBe(true)
    expect(ibanCheck('GB29NWBK60161331926819')).toBe(true)
    expect(ibanCheck('DE89 3704 0044 0532 0130 01')).toBe(false)
    expect(ibanCheck('DE89 3704 0044')).toBe(false) // wrong length
  })

  it('validates US SSN and UK NINO rules while rejecting disallowed prefixes/groups', () => {
    expect(usSsnCheck('123-45-6789')).toBe(true)
    expect(usSsnCheck('000-45-6789')).toBe(false)
    expect(usSsnCheck('666-45-6789')).toBe(false)
    expect(usSsnCheck('900-45-6789')).toBe(false)
    expect(usSsnCheck('123-00-6789')).toBe(false)
    expect(usSsnCheck('123-45-0000')).toBe(false)

    expect(ukNinoCheck('JX 12 34 56 C')).toBe(true)
    expect(ukNinoCheck('GB 12 34 56 A')).toBe(false)
    expect(ukNinoCheck('ZZ 12 34 56 A')).toBe(false)
    expect(ukNinoCheck('DA 12 34 56 A')).toBe(false)
  })

  it('validates Luhn payment card numbers', () => {
    expect(luhnCheck('4242 4242 4242 4242')).toBe(true)
    expect(luhnCheck('4242 4242 4242 4243')).toBe(false)
  })

  it('resolves regional rule packs by locale without false positives across locales', () => {
    expect(resolveLocaleRegions('zh-CN')).toEqual(['CN'])
    expect(resolveLocaleRegions('en-US')).toContain('US')
    expect(resolveLocaleRegions('en')).toEqual(expect.arrayContaining(['US', 'EU', 'UK']))

    const zhPacks = getDefaultPackIdsForLocale('zh-CN')
    expect(zhPacks).toContain('china')
    expect(zhPacks).not.toContain('pii-us')
    expect(zhPacks).not.toContain('pii-eu-uk')

    const enPacks = getDefaultPackIdsForLocale('en')
    expect(enPacks).toContain('pii-us')
    expect(enPacks).toContain('pii-eu-uk')
    expect(enPacks).not.toContain('china')

    const customPacks = getDefaultPackIdsForLocale({ regions: ['CN', 'US'] })
    expect(customPacks).toContain('china')
    expect(customPacks).toContain('pii-us')
    expect(customPacks).not.toContain('pii-eu-uk')

    // Whitespace-only regions fall back to locale
    const fallbackPacks = getDefaultPackIdsForLocale({ locale: 'zh-CN', regions: ['  '] })
    expect(fallbackPacks).toContain('china')
    expect(cnIdCardCheck('830000199001010012')).toBe(true)

    // Bare 11-digit number should not trigger CN_PHONE under English locale defaults
    expect(scanText('order_ref=13800138000', getRulesForLocale('en'))).toHaveLength(0)
    expect(scanText('phone=13800138000', getRulesForLocale('zh-CN')).some((f) => f.ruleId === 'china-mobile-phone')).toBe(true)
  })
})
