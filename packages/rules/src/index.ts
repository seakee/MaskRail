import type { RulePack } from '@maskrail/core'
import { aiToolsPack } from './ai-tools.js'
import { aiApiPack } from './ai-api.js'
import { chinaPack } from './china.js'
import { cloudPack } from './cloud.js'
import { dockerPack } from './docker.js'
import { envPack } from './env.js'
import { generalPack } from './general.js'
import { githubPack } from './github.js'
import { kubernetesPack } from './kubernetes.js'
import { nginxPack } from './nginx.js'
import { paymentsPack } from './payments.js'
import { webPack } from './web.js'
import { webhookPack } from './webhook.js'
import { withRuleReplacements } from './replacements.js'

const rawRulePacks: RulePack[] = [
  generalPack,
  aiApiPack,
  aiToolsPack,
  githubPack,
  cloudPack,
  paymentsPack,
  dockerPack,
  kubernetesPack,
  nginxPack,
  envPack,
  webPack,
  webhookPack,
  chinaPack,
]

export const rulePacks: RulePack[] = rawRulePacks.map(withRuleReplacements)

export function getEnabledRulePacks(enabledPackIds: string[]) {
  const enabled = new Set(enabledPackIds)
  return rulePacks.filter((pack) => enabled.has(pack.id))
}

export function getRulesFromPacks(enabledPackIds = rulePacks.filter((pack) => pack.defaultEnabled).map((pack) => pack.id)) {
  return getEnabledRulePacks(enabledPackIds).flatMap((pack) => pack.rules)
}

export type { RulePack }
