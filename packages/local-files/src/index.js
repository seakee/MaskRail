import { randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, delimiter, dirname, join, relative, resolve, sep } from 'node:path'
import { TextDecoder } from 'node:util'
import {
  AUTO_DISCOVERY_CONFIG_FILENAMES,
  MAX_CONFIG_BYTES,
  MAX_CUSTOM_RULE_PATTERN_LENGTH,
  compileGlob,
  createCodedError,
  createEmptyMaskRailConfig,
  getBuiltinIdSets,
  isFindingAllowlisted,
  isPathIgnored,
  isWithinRoot,
  loadMaskRailConfig,
  loadMaskRailModules,
  sha256FindingValue,
  validateCustomRulePattern,
  validateMaskRailConfigObject,
} from './config.js'

export {
  AUTO_DISCOVERY_CONFIG_FILENAMES,
  MAX_CONFIG_BYTES,
  MAX_CUSTOM_RULE_PATTERN_LENGTH,
  compileGlob,
  createEmptyMaskRailConfig,
  isFindingAllowlisted,
  loadMaskRailConfig,
  sha256FindingValue,
  validateCustomRulePattern,
  validateMaskRailConfigObject,
}

export const DEFAULT_MAX_TEXT_BYTES = 10 * 1024 * 1024
export const HARD_MAX_TEXT_BYTES = 50 * 1024 * 1024
export const BINARY_PROBE_BYTES = 8192

const HARD_EXCLUDED_DIRS = new Set(['.git', 'node_modules'])
const RISK_WEIGHT = {
  low: 1,
  medium: 2,
  high: 3,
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

export function normalizeMaxTextBytes(maxBytes) {
  if (maxBytes === undefined || maxBytes === null) {
    return DEFAULT_MAX_TEXT_BYTES
  }
  if (typeof maxBytes !== 'number' || !Number.isFinite(maxBytes)) {
    throw createCodedError('INVALID_MAX_BYTES', 'maxBytes must be a finite number')
  }
  return Math.min(HARD_MAX_TEXT_BYTES, Math.max(1, Math.floor(maxBytes)))
}

export function normalizeMinRisk(minRisk) {
  if (minRisk === undefined || minRisk === null) {
    return 'low'
  }
  if (minRisk !== 'low' && minRisk !== 'medium' && minRisk !== 'high') {
    throw createCodedError('INVALID_MIN_RISK', 'minRisk must be one of: low, medium, high')
  }
  return minRisk
}

export function decodeUtf8TextBuffer(buffer, { maxBytes } = {}) {
  const bytes = Buffer.isBuffer(buffer)
    ? buffer
    : ArrayBuffer.isView(buffer)
      ? Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : buffer instanceof ArrayBuffer
        ? Buffer.from(buffer)
        : null

  if (!bytes) {
    throw createCodedError('INVALID_BUFFER', 'Expected a Buffer, Uint8Array, or ArrayBuffer')
  }

  const effectiveMaxBytes = normalizeMaxTextBytes(maxBytes)
  if (bytes.byteLength > effectiveMaxBytes) {
    throw createCodedError(
      'FILE_TOO_LARGE',
      `Content size (${bytes.byteLength} bytes) exceeds maximum allowed size (${effectiveMaxBytes} bytes)`,
    )
  }

  const probeLength = Math.min(bytes.byteLength, BINARY_PROBE_BYTES)
  if (bytes.subarray(0, probeLength).includes(0x00)) {
    throw createCodedError('BINARY_FILE', 'Binary content detected (NUL byte found in probe window)')
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw createCodedError('INVALID_UTF8', 'Content is not valid UTF-8 text')
  }
}

export function getAllowedRootsFromEnv(value = process.env.MASKRAIL_ALLOWED_ROOTS) {
  if (value === undefined || value === null || String(value) === '') {
    return undefined
  }
  const roots = String(value)
    .split(delimiter)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => resolve(item))
  if (roots.length === 0) {
    throw createCodedError(
      'INVALID_ALLOWED_ROOTS',
      'MASKRAIL_ALLOWED_ROOTS / --roots must contain at least one non-empty directory path',
    )
  }
  return roots
}

export function summarizeFindings(findings, metadata = {}) {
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
    configPath: metadata.configPath ?? null,
    allowlistedCount: metadata.allowlistedCount ?? 0,
    disabledPackIds: metadata.disabledPackIds ?? [],
    disabledRuleIds: metadata.disabledRuleIds ?? [],
    customRuleCount: metadata.customRuleCount ?? 0,
  }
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
    throw createCodedError('OUTSIDE_ALLOWED_ROOTS', `${label} is outside MASKRAIL_ALLOWED_ROOTS`)
  }
}

async function readLocalFileBufferOnce(filePath, { maxBytes, noFollow = true } = {}) {
  const effectiveMaxBytes = normalizeMaxTextBytes(maxBytes)
  const preInfo = await lstat(filePath)
  if (noFollow && preInfo.isSymbolicLink()) {
    throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to read symbolic link: ${filePath}`)
  }
  if (preInfo.isSymbolicLink()) {
    const targetInfo = await stat(filePath)
    if (!targetInfo.isFile()) {
      throw createCodedError('NOT_A_FILE', `Input path is not a regular file: ${filePath}`)
    }
  } else if (!preInfo.isFile()) {
    throw createCodedError('NOT_A_FILE', `Input path is not a regular file: ${filePath}`)
  }

  const openFlags =
    constants.O_RDONLY |
    (noFollow && typeof constants.O_NOFOLLOW === 'number' ? constants.O_NOFOLLOW : 0) |
    (typeof constants.O_NONBLOCK === 'number' ? constants.O_NONBLOCK : 0)

  let handle
  try {
    handle = await open(filePath, openFlags)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    if (code === 'ELOOP') {
      throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to read symbolic link: ${filePath}`)
    }
    if (code === 'ENXIO') {
      throw createCodedError('NOT_A_FILE', `Input path is not a regular file: ${filePath}`)
    }
    throw error
  }

  try {
    const info = await handle.stat()
    if (!info.isFile()) {
      throw createCodedError('NOT_A_FILE', `Input path is not a regular file: ${filePath}`)
    }
    if (info.size > effectiveMaxBytes) {
      throw createCodedError(
        'FILE_TOO_LARGE',
        `File size (${info.size} bytes) exceeds maximum allowed size (${effectiveMaxBytes} bytes)`,
      )
    }

    const chunks = []
    let totalBytes = 0
    const chunkSize = Math.min(Math.max(info.size, 8192), 256 * 1024)
    while (true) {
      const buf = Buffer.allocUnsafe(chunkSize)
      const { bytesRead } = await handle.read(buf, 0, buf.length, null)
      if (bytesRead === 0) {
        break
      }
      totalBytes += bytesRead
      if (totalBytes > effectiveMaxBytes) {
        throw createCodedError(
          'FILE_TOO_LARGE',
          `File size exceeds maximum allowed size (${effectiveMaxBytes} bytes)`,
        )
      }
      chunks.push(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead))
    }

    return Buffer.concat(chunks, totalBytes)
  } finally {
    await handle.close()
  }
}

async function findExistingAncestor(resolvedPath) {
  const missingSegments = []
  let current = resolvedPath
  while (true) {
    try {
      const info = await lstat(current)
      return {
        existingPath: current,
        existingInfo: info,
        missingSegments: missingSegments.reverse(),
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        const parent = dirname(current)
        if (parent === current) {
          throw error
        }
        missingSegments.push(basename(current))
        current = parent
        continue
      }
      throw error
    }
  }
}

async function assertNoSymlinkPrefix(
  existingPath,
  existingInfo,
  { allowedRoots, realAllowedRoots, label, stopAnchor, isFinalFileTarget = false },
) {
  if (isFinalFileTarget && existingInfo.isSymbolicLink()) {
    throw createCodedError(
      'SYMLINK_NOT_ALLOWED',
      `Refusing to write through symbolic link in ${label}: ${existingPath}`,
    )
  }

  if (realAllowedRoots?.length) {
    const stopRoots = new Set([...(allowedRoots ?? []).map((item) => resolve(item)), ...realAllowedRoots])
    if (process.platform === 'darwin') {
      stopRoots.add('/var')
      stopRoots.add('/tmp')
      stopRoots.add('/etc')
    }
    let cursor = existingPath
    while (true) {
      if (stopRoots.has(cursor)) {
        return
      }
      const info = cursor === existingPath ? existingInfo : await lstat(cursor)
      if (info.isSymbolicLink()) {
        throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to write through symbolic link in ${label}: ${cursor}`)
      }
      const realCursor = await realpath(cursor)
      if (realAllowedRoots.includes(realCursor)) {
        return
      }
      const parent = dirname(cursor)
      if (parent === cursor) {
        return
      }
      cursor = parent
    }
  }

  const stopSet = new Set([resolve(tmpdir()), resolve(process.cwd())])
  if (stopAnchor) {
    stopSet.add(resolve(stopAnchor))
  }
  if (process.platform === 'darwin') {
    stopSet.add('/var')
    stopSet.add('/tmp')
    stopSet.add('/etc')
  }

  let cursor = existingPath
  while (true) {
    if (stopSet.has(cursor)) {
      return
    }
    const info = cursor === existingPath ? existingInfo : await lstat(cursor)
    if (info.isSymbolicLink()) {
      throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to write through symbolic link in ${label}: ${cursor}`)
    }
    const parent = dirname(cursor)
    if (parent === cursor) {
      return
    }
    cursor = parent
  }
}

async function validateAndPrepareOutputTarget({
  outputPath,
  allowedRoots,
  realAllowedRoots,
  realInputPath,
  overwrite = false,
  expectDirectory = false,
  label = expectDirectory ? 'outputDir' : 'outputPath',
}) {
  const resolvedOutputPath = resolve(String(outputPath))
  const { existingPath, existingInfo, missingSegments } = await findExistingAncestor(resolvedOutputPath)

  let realExistingPath
  try {
    realExistingPath = await realpath(existingPath)
  } catch (error) {
    if (
      existingInfo.isSymbolicLink() &&
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to write through dangling symbolic link in ${label}`)
    }
    throw error
  }

  const effectivePath =
    missingSegments.length > 0 ? resolve(realExistingPath, ...missingSegments) : realExistingPath

  assertAllowedPath(realExistingPath, realAllowedRoots, label)
  assertAllowedPath(effectivePath, realAllowedRoots, label)

  if (!expectDirectory && realInputPath && (effectivePath === realInputPath || resolvedOutputPath === realInputPath)) {
    throw createCodedError(
      'SAME_INPUT_OUTPUT',
      'Refusing to overwrite the input file; choose a different output path',
    )
  }
  if (expectDirectory && realInputPath) {
    if (effectivePath === realInputPath || resolvedOutputPath === realInputPath) {
      throw createCodedError(
        'SAME_INPUT_OUTPUT_DIR',
        'Refusing to use the same directory for inputDir and outputDir',
      )
    }
    if (isWithinRoot(realInputPath, effectivePath)) {
      throw createCodedError(
        'SAME_INPUT_OUTPUT_DIR',
        'Refusing to use an ancestor directory of inputDir as outputDir',
      )
    }
  }

  await assertNoSymlinkPrefix(existingPath, existingInfo, {
    allowedRoots,
    realAllowedRoots,
    label,
    stopAnchor: realInputPath ? dirname(realInputPath) : undefined,
    isFinalFileTarget: missingSegments.length === 0 && !expectDirectory,
  })

  const effectiveExistingInfo = existingInfo.isSymbolicLink() ? await stat(realExistingPath) : existingInfo

  if (missingSegments.length === 0) {
    if (expectDirectory) {
      if (!effectiveExistingInfo.isDirectory()) {
        throw createCodedError(
          'INVALID_OUTPUT_DIR',
          `Output directory path exists and is not a directory: ${resolvedOutputPath}`,
        )
      }
    } else {
      if (effectiveExistingInfo.isDirectory()) {
        throw createCodedError('INVALID_OUTPUT_PATH', `Output path is a directory: ${resolvedOutputPath}`)
      }
      if (!overwrite) {
        throw createCodedError('EEXIST', 'Output path already exists; pass overwrite/--overwrite to replace it')
      }
    }
  } else {
    if (!effectiveExistingInfo.isDirectory()) {
      throw createCodedError('ENOTDIR', `Output path ancestor is not a directory: ${existingPath}`)
    }
    const dirToCreate = expectDirectory ? effectivePath : dirname(effectivePath)
    await mkdir(dirToCreate, { recursive: true })
  }

  return {
    resolvedOutputPath,
    effectivePath,
  }
}

async function writeTextFileAtomically(targetPath, content, { overwrite = false } = {}) {
  if (!overwrite) {
    try {
      await lstat(targetPath)
      throw createCodedError('EEXIST', 'Output path already exists; pass overwrite/--overwrite to replace it')
    } catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) {
        throw error
      }
    }
  }

  const dir = dirname(targetPath)
  const base = basename(targetPath)
  const tempPath = join(dir, `.${base}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`)
  let wroteTemp = false

  try {
    await writeFile(tempPath, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
    wroteTemp = true
    await rename(tempPath, targetPath)
    wroteTemp = false
  } catch (error) {
    if (wroteTemp || (error && typeof error === 'object' && 'code' in error && error.code !== 'EEXIST')) {
      await unlink(tempPath).catch(() => {})
    }
    throw error
  }
}

function resolveEffectiveRules(modules, { rulePackIds, locale, regions, config }) {
  const { builtinPackIds, builtinRuleIds } = getBuiltinIdSets(modules)

  for (const customRule of config.customRules ?? []) {
    if (builtinRuleIds.has(customRule.id)) {
      throw createCodedError(
        'INVALID_CUSTOM_RULE',
        `Custom rule id "${customRule.id}" collides with a built-in rule id`,
      )
    }
  }

  let effectivePackIds
  if (rulePackIds !== undefined) {
    if (!Array.isArray(rulePackIds)) {
      throw createCodedError('UNKNOWN_RULE_PACK', 'rulePackIds must be an array of built-in rule pack IDs')
    }
    for (const id of rulePackIds) {
      if (typeof id !== 'string' || !builtinPackIds.has(id)) {
        throw createCodedError('UNKNOWN_RULE_PACK', `Unknown rule pack id: "${String(id)}"`)
      }
    }
    effectivePackIds = rulePackIds
  } else if (config.rulePackIds !== undefined) {
    for (const id of config.rulePackIds) {
      if (typeof id !== 'string' || !builtinPackIds.has(id)) {
        throw createCodedError('UNKNOWN_RULE_PACK', `Unknown rule pack id in config.rulePackIds: "${String(id)}"`)
      }
    }
    effectivePackIds = config.rulePackIds
  } else {
    const effectiveRegions = regions !== undefined ? regions : config.regions
    const effectiveLocale = locale !== undefined ? locale : config.locale
    const hasRegions = Array.isArray(effectiveRegions) && effectiveRegions.length > 0
    effectivePackIds = modules.getDefaultPackIdsForLocale({
      locale: effectiveLocale || (hasRegions ? undefined : modules.detectSystemLocale()),
      regions: hasRegions ? effectiveRegions : undefined,
    })
  }

  for (const id of config.disabledPackIds ?? []) {
    if (typeof id !== 'string' || !builtinPackIds.has(id)) {
      throw createCodedError('UNKNOWN_RULE_PACK', `Unknown rule pack id in disabledPackIds: "${String(id)}"`)
    }
  }

  const disabledPackSet = new Set(config.disabledPackIds ?? [])
  const activePackIds = effectivePackIds.filter((id) => !disabledPackSet.has(id))

  const disabledRuleSet = new Set(config.disabledRuleIds ?? [])
  const builtinRules = modules.getRulesFromPacks(activePackIds).filter((rule) => !disabledRuleSet.has(rule.id))
  const customRules = (config.customRules ?? []).filter((rule) => !disabledRuleSet.has(rule.id))
  const rules = [...builtinRules, ...customRules]

  if (rules.length === 0) {
    throw createCodedError(
      'EMPTY_RULE_SET',
      'Effective rule set is empty; check rulePackIds, disabledPackIds, and disabledRuleIds',
    )
  }

  return rules
}

function scanDecodedTextWithConfig(modules, text, { rulePackIds, locale, regions, minRisk, config, rules }) {
  const effectiveMinRisk = normalizeMinRisk(minRisk)
  const minWeight = RISK_WEIGHT[effectiveMinRisk]
  const effectiveRules = rules ?? resolveEffectiveRules(modules, { rulePackIds, locale, regions, config })

  let allowlistedCount = 0
  const findings = modules.scanText(text, effectiveRules, {
    filter: (candidate) => {
      if (isFindingAllowlisted(candidate.value, config.allowlist)) {
        allowlistedCount += 1
        return false
      }
      if (minWeight > 1 && RISK_WEIGHT[candidate.risk] < minWeight) {
        return false
      }
      return true
    },
  })

  const summary = summarizeFindings(findings, {
    configPath: config.configPath,
    allowlistedCount,
    disabledPackIds: config.disabledPackIds,
    disabledRuleIds: config.disabledRuleIds,
    customRuleCount: config.customRules.length,
  })

  return {
    findings,
    summary,
  }
}

function coerceInputToBuffer(content) {
  if (content === undefined || content === null) {
    throw createCodedError('MISSING_CONTENT', 'Missing content')
  }
  if (typeof content === 'string') {
    return Buffer.from(content, 'utf8')
  }
  return content
}

export async function scanTextContent({
  content,
  rulePackIds,
  locale,
  regions,
  minRisk,
  maxBytes,
  configPath,
  cwd,
  allowedRoots,
  allowAutoDiscovery = false,
} = {}) {
  const modules = await loadMaskRailModules()
  const config = await loadMaskRailConfig({
    configPath,
    cwd,
    allowedRoots,
    allowAutoDiscovery,
  })
  const text = decodeUtf8TextBuffer(coerceInputToBuffer(content), { maxBytes })
  return scanDecodedTextWithConfig(modules, text, {
    rulePackIds,
    locale,
    regions,
    minRisk,
    config,
  })
}

export async function redactTextContent({
  content,
  rulePackIds,
  locale,
  regions,
  minRisk,
  maxBytes,
  configPath,
  cwd,
  allowedRoots,
  allowAutoDiscovery = false,
} = {}) {
  const modules = await loadMaskRailModules()
  const config = await loadMaskRailConfig({
    configPath,
    cwd,
    allowedRoots,
    allowAutoDiscovery,
  })
  const text = decodeUtf8TextBuffer(coerceInputToBuffer(content), { maxBytes })
  const { findings, summary } = scanDecodedTextWithConfig(modules, text, {
    rulePackIds,
    locale,
    regions,
    minRisk,
    config,
  })
  const result = modules.redactText(text, findings)
  return {
    output: result.output,
    appliedFindingCount: result.appliedFindings.length,
    ...summary,
  }
}

export async function scanLocalTextFile({
  inputPath,
  rulePackIds,
  locale,
  regions,
  minRisk,
  maxBytes,
  configPath,
  cwd,
  allowedRoots,
  allowAutoDiscovery = false,
} = {}) {
  if (!inputPath) {
    throw new Error('Missing input path')
  }

  const modules = await loadMaskRailModules()
  const resolvedInputPath = resolve(String(inputPath))
  const realAllowedRoots = await resolveAllowedRoots(allowedRoots)
  const realInputPath = await realpath(resolvedInputPath)
  assertAllowedPath(realInputPath, realAllowedRoots, 'inputPath')

  const config = await loadMaskRailConfig({
    configPath,
    cwd,
    allowedRoots,
    allowAutoDiscovery,
  })

  const buffer = await readLocalFileBufferOnce(realInputPath, { maxBytes })
  const text = decodeUtf8TextBuffer(buffer, { maxBytes })
  const { findings, summary } = scanDecodedTextWithConfig(modules, text, {
    rulePackIds,
    locale,
    regions,
    minRisk,
    config,
  })

  return {
    inputPath: realInputPath,
    findings,
    summary,
  }
}

export async function redactLocalTextFile({
  inputPath,
  outputPath,
  rulePackIds,
  locale,
  regions,
  minRisk,
  maxBytes,
  configPath,
  cwd,
  allowedRoots,
  allowAutoDiscovery = false,
  overwrite = false,
} = {}) {
  if (!inputPath) {
    throw new Error('Missing input path')
  }
  if (!outputPath) {
    throw new Error('Missing output path')
  }

  const modules = await loadMaskRailModules()
  const resolvedInputPath = resolve(String(inputPath))
  const realAllowedRoots = await resolveAllowedRoots(allowedRoots)
  const realInputPath = await realpath(resolvedInputPath)
  assertAllowedPath(realInputPath, realAllowedRoots, 'inputPath')

  const config = await loadMaskRailConfig({
    configPath,
    cwd,
    allowedRoots,
    allowAutoDiscovery,
  })

  // Single-read pipeline: read input ONCE into Buffer, decode once, scan & redact in memory
  const buffer = await readLocalFileBufferOnce(realInputPath, { maxBytes })
  const text = decodeUtf8TextBuffer(buffer, { maxBytes })
  const { findings, summary } = scanDecodedTextWithConfig(modules, text, {
    rulePackIds,
    locale,
    regions,
    minRisk,
    config,
  })

  const { resolvedOutputPath, effectivePath } = await validateAndPrepareOutputTarget({
    outputPath,
    allowedRoots,
    realAllowedRoots,
    realInputPath,
    overwrite,
    expectDirectory: false,
    label: 'outputPath',
  })

  const result = modules.redactText(text, findings)
  await writeTextFileAtomically(effectivePath, result.output, { overwrite })

  return {
    inputPath: realInputPath,
    outputPath: resolvedOutputPath,
    appliedFindingCount: result.appliedFindings.length,
    ...summary,
  }
}

async function processLocalDirectory({
  inputDir,
  outputDir,
  glob,
  rulePackIds,
  locale,
  regions,
  minRisk,
  maxBytes,
  configPath,
  cwd,
  allowedRoots,
  allowAutoDiscovery = false,
  overwrite = false,
  redactMode = false,
}) {
  if (!inputDir) {
    throw new Error('Missing input directory')
  }
  if (redactMode && !outputDir) {
    throw new Error('Missing output directory')
  }

  const effectiveMaxBytes = normalizeMaxTextBytes(maxBytes)
  const effectiveMinRisk = normalizeMinRisk(minRisk)
  const modules = await loadMaskRailModules()
  const resolvedInputDir = resolve(String(inputDir))
  const realAllowedRoots = await resolveAllowedRoots(allowedRoots)
  const realInputDir = await realpath(resolvedInputDir)
  assertAllowedPath(realInputDir, realAllowedRoots, 'inputDir')

  const inputInfo = await stat(realInputDir)
  if (!inputInfo.isDirectory()) {
    throw createCodedError('NOT_A_DIRECTORY', `Input path is not a directory: ${realInputDir}`)
  }

  const config = await loadMaskRailConfig({
    configPath,
    cwd,
    allowedRoots,
    allowAutoDiscovery,
  })

  const effectiveRules = resolveEffectiveRules(modules, { rulePackIds, locale, regions, config })
  const globMatcher = glob ? compileGlob(glob) : null
  const ignoreMatchers = config.allowlist.ignoreMatchers

  let outputTarget = null
  let excludedOutputDirRealPath = null
  let excludedOutputDirIdentity = null
  if (redactMode) {
    outputTarget = await validateAndPrepareOutputTarget({
      outputPath: outputDir,
      allowedRoots,
      realAllowedRoots,
      realInputPath: realInputDir,
      overwrite,
      expectDirectory: true,
      label: 'outputDir',
    })
    excludedOutputDirRealPath = await realpath(outputTarget.effectivePath)
    const outputDirStat = await stat(excludedOutputDirRealPath)
    if (
      (outputDirStat.dev === inputInfo.dev && outputDirStat.ino === inputInfo.ino) ||
      isWithinRoot(realInputDir, excludedOutputDirRealPath)
    ) {
      throw createCodedError(
        'SAME_INPUT_OUTPUT_DIR',
        'Refusing to use inputDir or an ancestor directory of inputDir as outputDir',
      )
    }
    excludedOutputDirIdentity = { dev: outputDirStat.dev, ino: outputDirStat.ino }
  }
  const aggregateRisks = { high: 0, medium: 0, low: 0 }
  const aggregateRules = new Map()
  const files = []

  let scannedFiles = 0
  let writtenFiles = 0
  let filesWithFindings = 0
  let skippedSymlinks = 0
  let skippedBinary = 0
  let skippedInvalidUtf8 = 0
  let skippedOversized = 0
  let skippedIgnored = 0
  let totalFindings = 0
  let totalAppliedFindings = 0
  let totalAllowlisted = 0

  async function walk(currentDir) {
    const entries = await readdir(currentDir, { withFileTypes: true })
    entries.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))

    for (const entry of entries) {
      const entryPath = join(currentDir, entry.name)

      if (entry.isSymbolicLink()) {
        skippedSymlinks += 1
        continue
      }

      if (entry.isDirectory()) {
        if (HARD_EXCLUDED_DIRS.has(entry.name)) {
          continue
        }
        if (excludedOutputDirRealPath) {
          if (entryPath === excludedOutputDirRealPath) {
            continue
          }
          if (excludedOutputDirIdentity) {
            const dirInfo = await lstat(entryPath)
            if (dirInfo.isSymbolicLink()) {
              skippedSymlinks += 1
              continue
            }
            if (
              dirInfo.isDirectory() &&
              dirInfo.dev === excludedOutputDirIdentity.dev &&
              dirInfo.ino === excludedOutputDirIdentity.ino
            ) {
              continue
            }
          }
        }
        await walk(entryPath)
        continue
      }

      if (!entry.isFile()) {
        continue
      }

      const relPosix = relative(realInputDir, entryPath).split(sep).join('/')
      if (globMatcher && !globMatcher.test(relPosix)) {
        continue
      }

      if (isPathIgnored(relPosix, ignoreMatchers)) {
        skippedIgnored += 1
        continue
      }

      let text
      try {
        const buffer = await readLocalFileBufferOnce(entryPath, { maxBytes: effectiveMaxBytes, noFollow: true })
        text = decodeUtf8TextBuffer(buffer, { maxBytes: effectiveMaxBytes })
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
        if (code === 'BINARY_FILE') {
          skippedBinary += 1
          continue
        }
        if (code === 'INVALID_UTF8') {
          skippedInvalidUtf8 += 1
          continue
        }
        if (code === 'FILE_TOO_LARGE') {
          skippedOversized += 1
          continue
        }
        if (code === 'ELOOP' || code === 'SYMLINK_NOT_ALLOWED') {
          skippedSymlinks += 1
          continue
        }
        if (code === 'NOT_A_FILE') {
          continue
        }
        throw error
      }

      const { findings, summary } = scanDecodedTextWithConfig(modules, text, {
        rulePackIds,
        locale,
        regions,
        minRisk: effectiveMinRisk,
        config,
        rules: effectiveRules,
      })

      scannedFiles += 1
      totalFindings += summary.findingCount
      totalAllowlisted += summary.allowlistedCount
      if (summary.findingCount > 0) {
        filesWithFindings += 1
      }
      aggregateRisks.high += summary.risks.high
      aggregateRisks.medium += summary.risks.medium
      aggregateRisks.low += summary.risks.low
      for (const ruleHit of summary.rules) {
        aggregateRules.set(ruleHit.name, (aggregateRules.get(ruleHit.name) ?? 0) + ruleHit.count)
      }

      if (redactMode && outputTarget) {
        const relSegments = relPosix.split('/')
        const targetPhysicalPath = join(outputTarget.effectivePath, ...relSegments)
        const targetDisplayPath = join(outputTarget.resolvedOutputPath, ...relSegments)
        const preparedFileTarget = await validateAndPrepareOutputTarget({
          outputPath: targetPhysicalPath,
          allowedRoots,
          realAllowedRoots,
          realInputPath: entryPath,
          overwrite,
          expectDirectory: false,
          label: 'outputPath',
        })
        const redacted = modules.redactText(text, findings)
        await writeTextFileAtomically(preparedFileTarget.effectivePath, redacted.output, { overwrite })
        writtenFiles += 1
        totalAppliedFindings += redacted.appliedFindings.length

        files.push({
          path: relPosix,
          outputPath: targetDisplayPath,
          findingCount: summary.findingCount,
          appliedFindingCount: redacted.appliedFindings.length,
          allowlistedCount: summary.allowlistedCount,
          risks: summary.risks,
          rules: summary.rules,
        })
      } else {
        files.push({
          path: relPosix,
          findingCount: summary.findingCount,
          allowlistedCount: summary.allowlistedCount,
          risks: summary.risks,
          rules: summary.rules,
        })
      }
    }
  }

  await walk(realInputDir)

  const baseResult = {
    inputDir: realInputDir,
    scannedFiles,
    filesWithFindings,
    skippedSymlinks,
    skippedBinary,
    skippedInvalidUtf8,
    skippedOversized,
    skippedIgnored,
    findingCount: totalFindings,
    risks: aggregateRisks,
    rules: [...aggregateRules.entries()].map(([name, count]) => ({ name, count })),
    configPath: config.configPath,
    allowlistedCount: totalAllowlisted,
    disabledPackIds: config.disabledPackIds,
    disabledRuleIds: config.disabledRuleIds,
    customRuleCount: config.customRules.length,
    files,
  }

  if (redactMode && outputTarget) {
    return {
      ...baseResult,
      outputDir: outputTarget.resolvedOutputPath,
      writtenFiles,
      appliedFindingCount: totalAppliedFindings,
    }
  }

  return baseResult
}

export async function scanLocalDirectory(options = {}) {
  return processLocalDirectory({ ...options, redactMode: false })
}

export async function redactLocalDirectory(options = {}) {
  return processLocalDirectory({ ...options, redactMode: true })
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
