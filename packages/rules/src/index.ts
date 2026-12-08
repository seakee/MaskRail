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

  // Pass 1: exact locale tag match (e.g. 'en-us' -> US, 'en-gb' -> EU/UK, 'en' -> US/EU/UK, 'zh-cn' -> CN)
  for (const pack of regionalPacks) {
    const packLocales = (pack.locales ?? []).map((item) => item.toLowerCase())
    if (packLocales.includes(normalized)) {
      for (const region of pack.regions ?? []) {
        regions.add(region.toUpperCase())
      }
    }
  }

  // Pass 2: language prefix match when no exact subtag matched (e.g. 'de-de' -> 'de', 'en-au' -> 'en')
  if (regions.size === 0) {
    for (const pack of regionalPacks) {
      const packLocales = (pack.locales ?? []).map((item) => item.toLowerCase())
      const matched = packLocales.some(
        (tag) => normalized.startsWith(`${tag}-`) || tag.startsWith(`${normalized}-`),
      )
      if (matched) {
        for (const region of pack.regions ?? []) {
          regions.add(region.toUpperCase())
        }
      }
    }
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
      if (!pack.defaultEnabled) return false
      if ((pack.scope ?? 'global') === 'global') return true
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
