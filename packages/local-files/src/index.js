import { readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { delimiter, dirname, isAbsolute, relative, resolve } from 'node:path'

let maskRailModules

export async function loadMaskRailModules() {
  if (maskRailModules) {
    return maskRailModules
  }

  try {
    const [core, rules] = await Promise.all([import('@maskrail/core'), import('@maskrail/rules')])
    maskRailModules = { ...core, ...rules }
  } catch {
    const [core, rules] = await Promise.all([import('../../core/dist/index.js'), import('../../rules/dist/index.js')])
    maskRailModules = { ...core, ...rules }
  }

  return maskRailModules
}

export function getPackIdsFromCsv(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return undefined
  }
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function getPackIdsFromArray(value) {
  if (!Array.isArray(value)) {
    return undefined
  }
  return value.map((item) => String(item).trim()).filter(Boolean)
}

export function getRegionsFromCsv(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return undefined
  }
  return value
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean)
}

export function getRegionsFromArray(value) {
  if (!Array.isArray(value)) {
    return undefined
  }
  return value.map((item) => String(item).trim().toUpperCase()).filter(Boolean)
}

function resolveEffectiveRulePackIds(modules, { rulePackIds, locale, regions }) {
  if (rulePackIds !== undefined) {
    return rulePackIds
  }
  const hasRegions = Array.isArray(regions) && regions.length > 0
  return modules.getDefaultPackIdsForLocale({
    locale: locale || (hasRegions ? undefined : modules.detectSystemLocale()),
    regions: hasRegions ? regions : undefined,
  })
}

export function getAllowedRootsFromEnv(value = process.env.MASKRAIL_ALLOWED_ROOTS) {
  if (!value) {
    return undefined
  }
  return String(value)
    .split(delimiter)
    .map((item) => resolve(item.trim()))
    .filter(Boolean)
}

export function summarizeFindings(findings) {
  const risks = { high: 0, medium: 0, low: 0 }
  const rules = new Map()
  for (const finding of findings) {
    risks[finding.risk] += 1
    rules.set(finding.ruleName, (rules.get(finding.ruleName) ?? 0) + 1)
  }
  return {
    findingCount: findings.length,
    risks,
    rules: [...rules.entries()].map(([name, count]) => ({ name, count })),
  }
}

function isWithinRoot(filePath, root) {
  const relativePath = relative(root, filePath)
  return relativePath === '' || (relativePath !== '' && !relativePath.startsWith('..') && !isAbsolute(relativePath))
}

async function resolveAllowedRoots(allowedRoots) {
  if (!allowedRoots?.length) {
    return undefined
  }
  return Promise.all(allowedRoots.map((root) => realpath(root)))
}

function assertAllowedPath(filePath, allowedRoots, label) {
  if (!allowedRoots?.length) {
    return
  }
  if (!allowedRoots.some((root) => isWithinRoot(filePath, root))) {
    throw new Error(`${label} is outside MASKRAIL_ALLOWED_ROOTS`)
  }
}

async function resolveExistingPath(filePath) {
  return realpath(filePath)
}

async function resolveOutputBoundaryPath(filePath) {
  try {
    return await realpath(filePath)
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return realpath(dirname(filePath))
    }
    throw error
  }
}

async function assertReadableFile(filePath) {
  const info = await stat(filePath)
  if (!info.isFile()) {
    throw new Error(`Input path is not a file: ${filePath}`)
  }
}

export async function scanLocalTextFile({ inputPath, rulePackIds, locale, regions, allowedRoots } = {}) {
  if (!inputPath) {
    throw new Error('Missing input path')
  }

  const modules = await loadMaskRailModules()
  const resolvedInputPath = resolve(String(inputPath))
  const realAllowedRoots = await resolveAllowedRoots(allowedRoots)
  const realInputPath = await resolveExistingPath(resolvedInputPath)
  assertAllowedPath(realInputPath, realAllowedRoots, 'inputPath')
  await assertReadableFile(realInputPath)

  const input = await readFile(realInputPath, 'utf8')
  const effectivePackIds = resolveEffectiveRulePackIds(modules, { rulePackIds, locale, regions })
  const findings = modules.scanText(input, modules.getRulesFromPacks(effectivePackIds))
  return {
    inputPath: realInputPath,
    findings,
    summary: summarizeFindings(findings),
  }
}

export async function redactLocalTextFile({
  inputPath,
  outputPath,
  rulePackIds,
  locale,
  regions,
  allowedRoots,
  overwrite = false,
} = {}) {
  if (!outputPath) {
    throw new Error('Missing output path')
  }

  const resolvedOutputPath = resolve(String(outputPath))
  const scan = await scanLocalTextFile({ inputPath, rulePackIds, locale, regions, allowedRoots })
  const realAllowedRoots = await resolveAllowedRoots(allowedRoots)
  const outputBoundaryPath = await resolveOutputBoundaryPath(resolvedOutputPath)
  assertAllowedPath(outputBoundaryPath, realAllowedRoots, 'outputPath')
  if (scan.inputPath === resolvedOutputPath || scan.inputPath === outputBoundaryPath) {
    throw new Error('Refusing to overwrite the input file; choose a different output path')
  }

  const result = (await loadMaskRailModules()).redactText(await readFile(scan.inputPath, 'utf8'), scan.findings)
  try {
    await writeFile(resolvedOutputPath, result.output, { encoding: 'utf8', flag: overwrite ? 'w' : 'wx' })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST') {
      throw new Error('Output path already exists; pass overwrite/--overwrite to replace it')
    }
    throw error
  }

  return {
    inputPath: scan.inputPath,
    outputPath: resolvedOutputPath,
    appliedFindingCount: result.appliedFindings.length,
    ...scan.summary,
  }
}

export async function listRulePacks() {
  const modules = await loadMaskRailModules()
  return {
    rulePacks: modules.rulePacks.map((pack) => ({
      id: pack.id,
      name: pack.name,
      description: pack.description,
      defaultEnabled: pack.defaultEnabled,
      scope: pack.scope ?? 'global',
      regions: pack.regions ?? [],
      locales: pack.locales ?? [],
      ruleCount: pack.rules.length,
    })),
  }
}
