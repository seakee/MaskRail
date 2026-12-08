import { describe, expect, it } from 'vitest'
import {
  brCnpjCheck,
  brCpfCheck,
  cnIdCardCheck,
  cnUsccCheck,
  deSteuerIdCheck,
  esDniNieCheck,
  frNirCheck,
  getDefaultPackIdsForLocale,
  getRulesForLocale,
  ibanCheck,
  jpCorporateNumberCheck,
  jpMyNumberCheck,
  krBrnCheck,
  krRrnCheck,
  luhnCheck,
  resolveLocaleRegions,
  twNationalIdCheck,
  twUbnCheck,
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

  it('validates Japan My Number and Corporate Number (including T-prefixed invoice numbers)', () => {
    expect(jpMyNumberCheck('123456789018')).toBe(true)
    expect(jpMyNumberCheck('1234-5678-9018')).toBe(true)
    expect(jpMyNumberCheck('1234 5678 9018')).toBe(true)
    expect(jpMyNumberCheck('100000000030')).toBe(true) // rem === 1 -> check 0
    expect(jpMyNumberCheck('100000000110')).toBe(true) // rem === 0 -> check 0
    expect(jpMyNumberCheck('123456789019')).toBe(false)
    expect(jpMyNumberCheck('000000000000')).toBe(false)
    expect(jpMyNumberCheck('111111111111')).toBe(false)
    expect(jpMyNumberCheck('12345678901')).toBe(false)
    expect(jpMyNumberCheck('1234a56789018')).toBe(false)

    expect(jpCorporateNumberCheck('7123456789012')).toBe(true)
    expect(jpCorporateNumberCheck('T7123456789012')).toBe(true)
    expect(jpCorporateNumberCheck('t7-1234-5678-9012')).toBe(true)
    expect(jpCorporateNumberCheck('7000012050002')).toBe(true)
    expect(jpCorporateNumberCheck('8123456789012')).toBe(false)
    expect(jpCorporateNumberCheck('0123456789012')).toBe(false)
    expect(jpCorporateNumberCheck('X7123456789012')).toBe(false)
    expect(jpCorporateNumberCheck('712345678901')).toBe(false)
    expect(jpCorporateNumberCheck('9000000000000')).toBe(false) // all-zero 12-digit base rejected
  })

  it('validates South Korea RRN (native/foreigner/date/post-2020) and BRN', () => {
    expect(krRrnCheck('900101-1234568')).toBe(true)
    expect(krRrnCheck('040229-3123453')).toBe(true) // leap day 2004-02-29
    expect(krRrnCheck('880515-5123453')).toBe(true) // foreigner 1900s (base 13)
    expect(krRrnCheck('021020-7123454')).toBe(true) // foreigner 2000s (base 13)
    expect(krRrnCheck('900101-1234569')).toBe(false) // bad checksum
    expect(krRrnCheck('030229-3123453')).toBe(false) // non-leap year Feb 29
    expect(krRrnCheck('900230-1234568')).toBe(false) // invalid Gregorian date
    expect(krRrnCheck('900101-1000000', { requireChecksum: false })).toBe(false) // trailing 000000 rejected
    expect(krRrnCheck('201105-3999999')).toBe(false) // fails strict checksum
    expect(krRrnCheck('201105-3999999', { requireChecksum: false })).toBe(true) // post-Oct-2020 labeled random RRN
    expect(krRrnCheck('200230-3999999', { requireChecksum: false })).toBe(false) // date still enforced

    expect(krBrnCheck('123-45-67891')).toBe(true)
    expect(krBrnCheck('2118612342')).toBe(true)
    expect(krBrnCheck('123-45-67892')).toBe(false)
    expect(krBrnCheck('000-12-34560')).toBe(false)
    expect(krBrnCheck('111-11-11111')).toBe(false)
  })

  it('validates Taiwan National ID / ARC (including legacy A-D) and MOF 2023 UBN', () => {
    expect(twNationalIdCheck('A123456789')).toBe(true)
    expect(twNationalIdCheck('A800000014')).toBe(true) // new ARC 8/9
    expect(twNationalIdCheck('AC01234567')).toBe(true) // legacy ARC A-D
    expect(twNationalIdCheck('A123456788')).toBe(false)
    expect(twNationalIdCheck('A323456789')).toBe(false)

    expect(twUbnCheck('24536806')).toBe(true)
    expect(twUbnCheck('1045-8574')).toBe(true) // 7th digit === 7 special rule
    expect(twUbnCheck('24536807')).toBe(false)
    expect(twUbnCheck('00000000')).toBe(false)
  })

  it('validates German Steuer-ID, French NIR (incl. Corsica 2A/2B), and Spanish DNI/NIE', () => {
    expect(deSteuerIdCheck('86095742719')).toBe(true)
    expect(deSteuerIdCheck('86 095 742 719')).toBe(true)
    expect(deSteuerIdCheck('12345671813')).toBe(true) // 2016+ 3-repeat non-consecutive
    expect(deSteuerIdCheck('11123456780')).toBe(false) // consecutive triple rejected
    expect(deSteuerIdCheck('06095742719')).toBe(false) // leading zero rejected
    expect(deSteuerIdCheck('86095742718')).toBe(false) // bad check digit

    expect(frNirCheck('1 85 05 78 006 084 91')).toBe(true)
    expect(frNirCheck('1 85 05 2A 006 084 35')).toBe(true) // Corsica 2A -> 19
    expect(frNirCheck('2 90 20 2B 123 456 05')).toBe(true) // Corsica 2B -> 18 & month 20
    expect(frNirCheck('2 80 99 99 123 456 57')).toBe(true) // special month 99
    expect(frNirCheck('1 85 05 78 006 084 90')).toBe(false)
    expect(frNirCheck('1 85 00 78 006 084 91')).toBe(false) // invalid month 00
    expect(frNirCheck('1 85 13 78 006 084 91')).toBe(false) // invalid month 13
    expect(frNirCheck('1 00 20 00 000 000 67')).toBe(false) // zero department / zero birth serial rejected

    expect(esDniNieCheck('12345678Z')).toBe(true)
    expect(esDniNieCheck('12345678-Z')).toBe(true)
    expect(esDniNieCheck('X1234567L')).toBe(true)
    expect(esDniNieCheck('Y2345678Z')).toBe(true)
    expect(esDniNieCheck('Z3456789D')).toBe(true)
    expect(esDniNieCheck('00000000T')).toBe(false)
    expect(esDniNieCheck('X0000000T')).toBe(false) // zero-mapped NIE rejected
    expect(esDniNieCheck('12345678z')).toBe(false) // lowercase rejected
    expect(esDniNieCheck('90415821e')).toBe(false) // lowercase Git short SHA rejected
    expect(esDniNieCheck('12345678A')).toBe(false)
  })

  it('validates Brazil CPF and numeric / 2026 alphanumeric CNPJ', () => {
    expect(brCpfCheck('529.982.247-25')).toBe(true)
    expect(brCpfCheck('52998224725')).toBe(true)
    expect(brCpfCheck('529.982.247-24')).toBe(false)
    expect(brCpfCheck('111.111.111-11')).toBe(false)

    expect(brCnpjCheck('11.222.333/0001-81')).toBe(true)
    expect(brCnpjCheck('11222333000181')).toBe(true)
    expect(brCnpjCheck('12.ABC.345/01DE-35')).toBe(true) // 2026 alphanumeric CNPJ
    expect(brCnpjCheck('12.ABC.345/01DE-36')).toBe(false)
    expect(brCnpjCheck('00.000.000/0000-00')).toBe(false)
    expect(brCnpjCheck('AA.AAA.AAA/AAAA-00')).toBe(false)
    expect(brCnpjCheck('11.111.111/1111-80')).toBe(false) // repeated 12-char base rejected
    expect(brCnpjCheck('AA.AAA.AAA/AAAA-45')).toBe(false) // repeated alphanumeric 12-char base rejected
  })

  it('resolves exact and longest-prefix BCP 47 locales across all regional packs without cross-region leakage', () => {
    const cases: Array<[string, string[], string[]]> = [
      ['zh-Hant-TW', ['TW'], ['pii-tw']],
      ['zh-Hant-HK', ['TW'], ['pii-tw']],
      ['zh-Hant-SG', ['TW'], ['pii-tw']],
      ['zh-TW', ['TW'], ['pii-tw']],
      ['zh-CN', ['CN'], ['china']],
      ['zh-Hans-CN', ['CN'], ['china']],
      ['zh', ['CN'], ['china']],
      ['ja', ['JP'], ['pii-jp']],
      ['ja-JP', ['JP'], ['pii-jp']],
      ['ko', ['KR'], ['pii-kr']],
      ['ko-KR', ['KR'], ['pii-kr']],
      ['de', ['EU', 'UK'], ['pii-eu-uk']],
      ['de-DE', ['EU', 'UK'], ['pii-eu-uk']],
      ['fr-FR', ['EU', 'UK'], ['pii-eu-uk']],
      ['es-ES', ['EU', 'UK'], ['pii-eu-uk']],
      ['pt', ['EU', 'UK'], ['pii-eu-uk']],
      ['pt-PT', ['EU', 'UK'], ['pii-eu-uk']],
      ['pt-BR', ['BR'], ['pii-latam']],
      ['pt-Latn-BR', ['BR'], ['pii-latam']],
      ['en-US', ['US'], ['pii-us']],
      ['en-Latn-US', ['US'], ['pii-us']],
      ['en-GB', ['EU', 'UK'], ['pii-eu-uk']],
      ['en-Latn-GB', ['EU', 'UK'], ['pii-eu-uk']],
    ]

    const allRegionalPackIds = ['china', 'pii-us', 'pii-eu-uk', 'pii-jp', 'pii-kr', 'pii-tw', 'pii-latam']

    for (const [locale, expectedRegions, expectedRegionalPacks] of cases) {
      expect(resolveLocaleRegions(locale), `regions for ${locale}`).toEqual(expectedRegions)
      const packIds = getDefaultPackIdsForLocale(locale)
      for (const id of expectedRegionalPacks) {
        expect(packIds, `${locale} should enable ${id}`).toContain(id)
      }
      for (const id of allRegionalPackIds) {
        if (!expectedRegionalPacks.includes(id)) {
          expect(packIds, `${locale} should NOT enable ${id}`).not.toContain(id)
        }
      }
    }
  })
})
