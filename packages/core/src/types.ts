export type RiskLevel = 'high' | 'medium' | 'low'

export type RedactionRule = {
  id: string
  name: string
  description: string
  risk: RiskLevel
  category: string
  pattern: RegExp
  placeholder: string
  priority?: number
  validate?: (value: string, input: string, match: RegExpExecArray) => boolean
  narrowOnOverlap?: (
    candidate: { start: number; end: number; value: string },
    overlappingAccepted: { start: number; end: number; value: string },
  ) => { start: number; end: number; value: string } | null
  replace?: (value: string, index: number) => string
  preserve?: 'none' | 'partial' | 'structure'
  examples?: string[]
}

export type Finding = {
  id: string
  ruleId: string
  ruleName: string
  category: string
  risk: RiskLevel
  start: number
  end: number
  value: string
  maskedPreview: string
  replacement: string
  enabled: boolean
  priority?: number
}

export type RulePackScope = 'global' | 'regional'

export type RulePack = {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  scope?: RulePackScope
  regions?: string[]
  locales?: string[]
  rules: RedactionRule[]
  examples: string[]
}
