import type { Finding, RiskLevel } from '@maskrail/core'

export interface RuleHitSummary {
  name: string
  count: number
}

export interface FindingsSummary {
  findingCount: number
  risks: Record<RiskLevel, number>
  rules: RuleHitSummary[]
}

export interface ScanLocalTextFileOptions {
  inputPath?: string
  rulePackIds?: string[]
  allowedRoots?: string[]
}

export interface ScanLocalTextFileResult {
  inputPath: string
  findings: Finding[]
  summary: FindingsSummary
}

export interface RedactLocalTextFileOptions extends ScanLocalTextFileOptions {
  outputPath?: string
  overwrite?: boolean
}

export interface RedactLocalTextFileResult extends FindingsSummary {
  inputPath: string
  outputPath: string
  appliedFindingCount: number
}

export interface RulePackSummary {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  ruleCount: number
}

export function getPackIdsFromCsv(value?: string | boolean): string[] | undefined
export function getPackIdsFromArray(value?: unknown): string[] | undefined
export function getAllowedRootsFromEnv(value?: string): string[] | undefined
export function summarizeFindings(findings: Finding[]): FindingsSummary
export function scanLocalTextFile(options?: ScanLocalTextFileOptions): Promise<ScanLocalTextFileResult>
export function redactLocalTextFile(options?: RedactLocalTextFileOptions): Promise<RedactLocalTextFileResult>
export function listRulePacks(): Promise<{ rulePacks: RulePackSummary[] }>
