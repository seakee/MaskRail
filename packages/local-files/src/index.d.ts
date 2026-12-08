import type { Finding, RedactionRule, RiskLevel, RulePackScope } from '@maskrail/core'

export const DEFAULT_MAX_TEXT_BYTES: number
export const HARD_MAX_TEXT_BYTES: number
export const BINARY_PROBE_BYTES: number
export const AUTO_DISCOVERY_CONFIG_FILENAMES: readonly string[]
export const MAX_CONFIG_BYTES: number
export const MAX_CUSTOM_RULE_PATTERN_LENGTH: number

export interface RuleHitSummary {
  name: string
  count: number
}

export interface FindingsSummary {
  findingCount: number
  risks: Record<RiskLevel, number>
  rules: RuleHitSummary[]
  configPath: string | null
  allowlistedCount: number
  disabledPackIds: string[]
  disabledRuleIds: string[]
  customRuleCount: number
}

export interface MaskRailAllowlistConfig {
  hashes?: string[]
  literals?: string[]
  ignorePaths?: string[]
}

export interface MaskRailCustomRuleConfig {
  id: string
  name: string
  pattern: string
  flags?: string
  risk?: RiskLevel
  category?: string
  placeholder?: string
  priority?: number
  description?: string
}

export interface MaskRailConfigInput {
  locale?: string
  regions?: string[]
  rulePackIds?: string[]
  disabledPackIds?: string[]
  disabledRuleIds?: string[]
  allowlist?: MaskRailAllowlistConfig
  customRules?: MaskRailCustomRuleConfig[]
}

export interface ResolvedMaskRailAllowlist {
  hashes: string[]
  literals: string[]
  ignorePaths: string[]
  hashSet: Set<string>
  literalSet: Set<string>
  ignoreMatchers: Array<{ raw: string; regex: RegExp; dirPrefix: string | null }>
}

export interface ResolvedMaskRailConfig {
  configPath: string | null
  locale?: string
  regions?: string[]
  rulePackIds?: string[]
  disabledPackIds: string[]
  disabledRuleIds: string[]
  allowlist: ResolvedMaskRailAllowlist
  customRules: RedactionRule[]
}

export interface ValidateMaskRailConfigOptions {
  builtinRuleIds?: Iterable<string>
  builtinPackIds?: Iterable<string>
}

export interface LoadMaskRailConfigOptions {
  configPath?: string
  cwd?: string
  allowedRoots?: string[]
  allowAutoDiscovery?: boolean
}
export interface DecodeUtf8TextBufferOptions {
  maxBytes?: number
}

export interface CommonScanOptions {
  rulePackIds?: string[]
  locale?: string
  regions?: string[]
  minRisk?: RiskLevel
  maxBytes?: number
  configPath?: string
  cwd?: string
  allowedRoots?: string[]
  allowAutoDiscovery?: boolean
}

export interface ScanTextContentOptions extends CommonScanOptions {
  content?: ArrayBufferView | ArrayBuffer | string
}

export interface ScanTextContentResult {
  findings: Finding[]
  summary: FindingsSummary
}

export interface RedactTextContentResult extends FindingsSummary {
  output: string
  appliedFindingCount: number
}

export interface ScanLocalTextFileOptions extends CommonScanOptions {
  inputPath?: string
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

export interface DirectoryFileScanSummary {
  path: string
  findingCount: number
  allowlistedCount: number
  risks: Record<RiskLevel, number>
  rules: RuleHitSummary[]
}

export interface DirectoryFileRedactSummary extends DirectoryFileScanSummary {
  outputPath: string
  appliedFindingCount: number
}

export interface ScanLocalDirectoryOptions extends CommonScanOptions {
  inputDir?: string
  glob?: string
}

export interface ScanLocalDirectoryResult extends FindingsSummary {
  inputDir: string
  scannedFiles: number
  filesWithFindings: number
  skippedSymlinks: number
  skippedBinary: number
  skippedInvalidUtf8: number
  skippedOversized: number
  skippedIgnored: number
  files: DirectoryFileScanSummary[]
}

export interface RedactLocalDirectoryOptions extends ScanLocalDirectoryOptions {
  outputDir?: string
  overwrite?: boolean
}

export interface RedactLocalDirectoryResult extends FindingsSummary {
  inputDir: string
  outputDir: string
  scannedFiles: number
  writtenFiles: number
  filesWithFindings: number
  skippedSymlinks: number
  skippedBinary: number
  skippedInvalidUtf8: number
  skippedOversized: number
  skippedIgnored: number
  appliedFindingCount: number
  files: DirectoryFileRedactSummary[]
}

export interface RulePackSummary {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  scope: RulePackScope
  regions: string[]
  locales: string[]
  ruleCount: number
}

export function getPackIdsFromCsv(value?: string | boolean): string[] | undefined
export function getPackIdsFromArray(value?: unknown): string[] | undefined
export function getRegionsFromCsv(value?: string | boolean): string[] | undefined
export function getRegionsFromArray(value?: unknown): string[] | undefined
export function getAllowedRootsFromEnv(value?: string | null): string[] | undefined
export function normalizeMaxTextBytes(maxBytes?: number | null): number
export function normalizeMinRisk(minRisk?: string | null): RiskLevel
export function decodeUtf8TextBuffer(
  buffer: ArrayBufferView | ArrayBuffer,
  options?: DecodeUtf8TextBufferOptions,
): string
export function sha256FindingValue(value: string): string
export function compileGlob(pattern: string): RegExp
export function validateCustomRulePattern(pattern: string, flags?: string): { regex: RegExp; flags: string }
export function createEmptyMaskRailConfig(): ResolvedMaskRailConfig
export function validateMaskRailConfigObject(
  raw: unknown,
  configPath?: string | null,
  options?: ValidateMaskRailConfigOptions,
): ResolvedMaskRailConfig
export function loadMaskRailConfig(options?: LoadMaskRailConfigOptions): Promise<ResolvedMaskRailConfig>
export function isFindingAllowlisted(value: string, allowlist?: ResolvedMaskRailAllowlist): boolean
export function summarizeFindings(
  findings: Finding[],
  metadata?: Partial<
    Pick<FindingsSummary, 'configPath' | 'allowlistedCount' | 'disabledPackIds' | 'disabledRuleIds' | 'customRuleCount'>
  >,
): FindingsSummary
export function scanTextContent(options?: ScanTextContentOptions): Promise<ScanTextContentResult>
export function redactTextContent(options?: ScanTextContentOptions): Promise<RedactTextContentResult>
export function scanLocalTextFile(options?: ScanLocalTextFileOptions): Promise<ScanLocalTextFileResult>
export function redactLocalTextFile(options?: RedactLocalTextFileOptions): Promise<RedactLocalTextFileResult>
export function scanLocalDirectory(options?: ScanLocalDirectoryOptions): Promise<ScanLocalDirectoryResult>
export function redactLocalDirectory(options?: RedactLocalDirectoryOptions): Promise<RedactLocalDirectoryResult>
export function listRulePacks(): Promise<{ rulePacks: RulePackSummary[] }>
