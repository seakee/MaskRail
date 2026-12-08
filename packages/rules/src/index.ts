import type { RulePack, RulePackScope } from '@maskrail/core'
import { aiToolsPack } from './ai-tools.js'
import { aiApiPack } from './ai-api.js'
import { chinaPack } from './china.js'
import { cloudPack } from './cloud.js'
import { devSaasPack } from './dev-saas.js'
import { dockerPack } from './docker.js'
import { envPack } from './env.js'
import { generalPack } from './general.js'
import { githubPack } from './github.js'
import { kubernetesPack } from './kubernetes.js'
import { nginxPack } from './nginx.js'
import { paymentsPack } from './payments.js'
import { piiEuUkPack } from './pii-eu-uk.js'
import { piiUsPack } from './pii-us.js'
import { piiJpPack } from './pii-jp.js'
import { piiKrPack } from './pii-kr.js'
import { piiLatamPack } from './pii-latam.js'
import { piiTwPack } from './pii-tw.js'
import { webPack } from './web.js'
import { webhookPack } from './webhook.js'
import { withRuleReplacements } from './replacements.js'

export {
  luhnCheck,
  cnIdCardCheck,
  cnUsccCheck,
  ibanCheck,
  usSsnCheck,
  ukNinoCheck,
  jpMyNumberCheck,
  jpCorporateNumberCheck,
  krRrnCheck,
  krBrnCheck,
  twNationalIdCheck,
  twUbnCheck,
  deSteuerIdCheck,
  frNirCheck,
  esDniNieCheck,
  brCpfCheck,
  brCnpjCheck,
} from './validators.js'

const rawRulePacks: RulePack[] = [
  generalPack,
  aiApiPack,
  aiToolsPack,
  githubPack,
  devSaasPack,
  cloudPack,
  paymentsPack,
  dockerPack,
  kubernetesPack,
  nginxPack,
  envPack,
  webPack,
  webhookPack,
  chinaPack,
  piiUsPack,
  piiEuUkPack,
  piiJpPack,
  piiKrPack,
  piiTwPack,
  piiLatamPack,
]

export const rulePacks: RulePack[] = rawRulePacks.map((pack) => ({
  scope: 'global' as RulePackScope,
  ...withRuleReplacements(pack),
}))

function normalizeLocaleTag(locale?: string): string {
  if (!locale) return ''
  return locale.trim().replace(/_/g, '-').split('.')[0].split('@')[0].toLowerCase()
}

export function detectSystemLocale(): string {
  const runtimeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  if (runtimeEnv) {
    const envLocale = runtimeEnv.LC_ALL || runtimeEnv.LC_MESSAGES || runtimeEnv.LANG
    if (envLocale && !/^(c|posix)(\.|$)/i.test(envLocale.trim())) {
      return normalizeLocaleTag(envLocale)
    }
  }
  try {
    const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale
    if (intlLocale) {
      return normalizeLocaleTag(intlLocale)
    }
  } catch {
    // Fallback to English when Intl locale is unavailable
  }
  return 'en'
}

export function resolveLocaleRegions(locale?: string): string[] {
  const normalized = normalizeLocaleTag(locale) || 'en'
  const regions = new Set<string>()
  const regionalPacks = rulePacks.filter((pack) => pack.scope === 'regional')

  const matchCandidate = (candidate: string) => {
    for (const pack of regionalPacks) {
      const packLocales = (pack.locales ?? []).map((item) => item.toLowerCase())
      if (packLocales.includes(candidate)) {
        for (const region of pack.regions ?? []) {
          regions.add(region.toUpperCase())
        }
      }
    }
  }

  // Match exact locale tag first, then walk longest-to-shortest BCP 47 subtag prefixes down to length 2
  // (e.g. 'zh-hant-tw' -> 'zh-hant' -> TW without ever falling down to 'zh' -> CN).
  const parts = normalized.split('-').filter(Boolean)
  for (let len = parts.length; len >= 2; len -= 1) {
    matchCandidate(parts.slice(0, len).join('-'))
    if (regions.size > 0) {
      break
    }
  }

  // Honor explicit region subtags across 4-letter ISO 15924 script subtags (e.g. 'pt-latn-br' -> 'pt-br',
  // 'en-latn-us' -> 'en-us', 'en-latn-gb' -> 'en-gb') before falling back to the bare language subtag.
  if (
    regions.size === 0 &&
    parts.length >= 3 &&
    parts[1].length === 4 &&
    /^[a-z]{4}$/.test(parts[1]) &&
    /^(?:[a-z]{2}|\d{3})$/.test(parts[2])
  ) {
    matchCandidate(`${parts[0]}-${parts[2]}`)
  }

  // Finally fall back to the bare primary language subtag (e.g. 'en', 'pt', 'zh', 'de').
  if (regions.size === 0 && parts.length >= 1) {
    matchCandidate(parts[0])
  }

  if (regions.size === 0) {
    regions.add('US')
    regions.add('EU')
    regions.add('UK')
  }

  return [...regions]
}

export interface LocalePackOptions {
  locale?: string
  regions?: readonly string[]
}

export function getDefaultPackIdsForLocale(options?: string | LocalePackOptions): string[] {
  const locale = typeof options === 'string' ? options : options?.locale
  const normalizedRegions =
    typeof options === 'object' && Array.isArray(options?.regions)
      ? options.regions.map((r) => r.trim().toUpperCase()).filter(Boolean)
      : []
  const activeRegions = new Set(
    normalizedRegions.length > 0 ? normalizedRegions : resolveLocaleRegions(locale ?? 'en'),
  )
  return rulePacks
    .filter((pack) => {
      if ((pack.scope ?? 'global') === 'global') return pack.defaultEnabled
      return (pack.regions ?? []).some((region) => activeRegions.has(region.toUpperCase()))
    })
    .map((pack) => pack.id)
}

export function getRulesForLocale(options?: string | LocalePackOptions) {
  return getRulesFromPacks(getDefaultPackIdsForLocale(options))
}

export function getEnabledRulePacks(enabledPackIds: string[]) {
  const enabled = new Set(enabledPackIds)
  return rulePacks.filter((pack) => enabled.has(pack.id))
}

export function getRulesFromPacks(
  enabledPackIds = rulePacks.filter((pack) => pack.defaultEnabled).map((pack) => pack.id),
) {
  return getEnabledRulePacks(enabledPackIds).flatMap((pack) => pack.rules)
}

export type { RulePack, RulePackScope }
