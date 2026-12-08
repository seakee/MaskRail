#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import {
  BINARY_PROBE_BYTES,
  getAllowedRootsFromEnv,
  getPackIdsFromCsv,
  getRegionsFromCsv,
  listRulePacks,
  normalizeMaxTextBytes,
  normalizeMinRisk,
  redactLocalDirectory,
  redactLocalTextFile,
  redactTextContent,
  scanLocalDirectory,
  scanLocalTextFile,
  scanTextContent,
} from '@maskrail/local-files'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const BOOLEAN_FLAGS = new Set([
  'stdin',
  'no-config',
  'fail-on-findings',
  'overwrite',
  'force',
  'stats-stderr',
])

const SCAN_ALLOWED_FLAGS = new Set([
  'in',
  'stdin',
  'dir',
  'glob',
  'config',
  'no-config',
  'fail-on-findings',
  'min-risk',
  'max-bytes',
  'packs',
  'locale',
  'region',
  'regions',
  'roots',
])

const REDACT_ALLOWED_FLAGS = new Set([
  'in',
  'out',
  'stdin',
  'stats-stderr',
  'dir',
  'out-dir',
  'glob',
  'config',
  'no-config',
  'min-risk',
  'max-bytes',
  'packs',
  'locale',
  'region',
  'regions',
  'roots',
  'overwrite',
  'force',
])

function parseArgs(argv) {
  const normalizedArgv = argv[0] === '--' ? argv.slice(1) : argv
  const [command, ...rest] = normalizedArgv
  const options = {}
  const positionals = []

  for (let index = 0; index < rest.length; index += 1) {
    const item = rest[index]
    if (!item.startsWith('--')) {
      positionals.push(item)
      continue
    }

    const eqIndex = item.indexOf('=')
    if (eqIndex !== -1) {
      const key = item.slice(2, eqIndex)
      const val = item.slice(eqIndex + 1)
      if (BOOLEAN_FLAGS.has(key)) {
        throw new Error(`Flag --${key} does not accept a value`)
      }
      options[key] = val
      continue
    }

    const key = item.slice(2)
    if (BOOLEAN_FLAGS.has(key)) {
      options[key] = true
      continue
    }

    const value = rest[index + 1]
    if (value === undefined || value.startsWith('--')) {
      options[key] = true
      continue
    }
    options[key] = value
    index += 1
  }

  return { command, options, positionals }
}

function assertAllowedFlags(options, allowedFlags, positionals) {
  if (positionals.length > 0) {
    throw new Error(`Unexpected positional argument: ${positionals[0]}`)
  }
  for (const key of Object.keys(options)) {
    if (!allowedFlags.has(key)) {
      throw new Error(`Unknown option: --${key}`)
    }
  }
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

function assertStringOption(options, name) {
  if (options[name] === true) {
    throw new Error(`Missing value for --${name}`)
  }
  if (typeof options[name] === 'string' && !options[name].trim()) {
    throw new Error(`Empty value for --${name}`)
  }
}

function parseMaxBytesOption(options) {
  assertStringOption(options, 'max-bytes')
  if (options['max-bytes'] === undefined) {
    return undefined
  }
  const raw = String(options['max-bytes']).trim()
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error('Invalid value for --max-bytes: expected a positive integer')
  }
  const parsed = Number(raw)
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error('Invalid value for --max-bytes: expected a positive integer')
  }
  return normalizeMaxTextBytes(parsed)
}

function parseMinRiskOption(options) {
  assertStringOption(options, 'min-risk')
  if (options['min-risk'] === undefined) {
    return undefined
  }
  return normalizeMinRisk(String(options['min-risk']).trim())
}

function resolveAllowedRoots(options) {
  assertStringOption(options, 'roots')
  if (options.roots !== undefined) {
    if (!options.roots.trim()) {
      throw new Error('Empty value for --roots: specify at least one directory path')
    }
    return getAllowedRootsFromEnv(options.roots)
  }
  return getAllowedRootsFromEnv()
}

function resolveCommonOptions(options) {
  assertStringOption(options, 'packs')
  assertStringOption(options, 'locale')
  assertStringOption(options, 'region')
  assertStringOption(options, 'regions')
  assertStringOption(options, 'config')

  if (options.config !== undefined && options['no-config']) {
    throw new Error('--config and --no-config are mutually exclusive')
  }

  const configPath = typeof options.config === 'string' ? options.config.trim() : undefined
  const allowAutoDiscovery = !options['no-config'] && !configPath

  const rulePackIds = getPackIdsFromCsv(options.packs)
  if (options.packs !== undefined && (!rulePackIds || rulePackIds.length === 0)) {
    throw new Error('Empty value for --packs: specify at least one rule pack ID')
  }

  const rawRegions = options.region ?? options.regions
  const regions = getRegionsFromCsv(rawRegions)
  if (rawRegions !== undefined && (!regions || regions.length === 0)) {
    throw new Error('Empty value for --region: specify at least one region code')
  }

  return {
    rulePackIds,
    locale: typeof options.locale === 'string' ? options.locale.trim() : undefined,
    regions,
    minRisk: parseMinRiskOption(options),
    maxBytes: parseMaxBytesOption(options),
    configPath,
    allowAutoDiscovery,
    cwd: process.cwd(),
    allowedRoots: resolveAllowedRoots(options),
  }
}

function resolveSourceMode(options) {
  assertStringOption(options, 'in')
  assertStringOption(options, 'dir')

  const hasIn = options.in !== undefined
  const hasStdin = Boolean(options.stdin)
  const hasDir = options.dir !== undefined
  const sourceCount = Number(hasIn) + Number(hasStdin) + Number(hasDir)

  if (sourceCount === 0) {
    throw new Error('Missing input source: specify exactly one of --in <file>, --stdin, or --dir <dir>')
  }
  if (sourceCount > 1) {
    throw new Error('Source options --in, --stdin, and --dir are mutually exclusive')
  }

  if (hasIn) return 'file'
  if (hasStdin) return 'stdin'
  return 'dir'
}

async function readStdinBuffer(maxBytes) {
  const effectiveMaxBytes = normalizeMaxTextBytes(maxBytes)
  const chunks = []
  let totalBytes = 0
  let probeChecked = 0

  for await (const chunk of process.stdin) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buf.byteLength
    if (totalBytes > effectiveMaxBytes) {
      process.stdin.destroy()
      const error = new Error(
        `Stdin size exceeds maximum allowed size (${effectiveMaxBytes} bytes)`,
      )
      error.code = 'FILE_TOO_LARGE'
      throw error
    }

    if (probeChecked < BINARY_PROBE_BYTES) {
      const sliceLen = Math.min(buf.byteLength, BINARY_PROBE_BYTES - probeChecked)
      if (buf.subarray(0, sliceLen).includes(0x00)) {
        process.stdin.destroy()
        const error = new Error('Binary content detected (NUL byte found in probe window)')
        error.code = 'BINARY_FILE'
        throw error
      }
      probeChecked += sliceLen
    }

    chunks.push(buf)
  }

  return Buffer.concat(chunks, totalBytes)
}

async function runScan(options, positionals) {
  assertAllowedFlags(options, SCAN_ALLOWED_FLAGS, positionals)
  const mode = resolveSourceMode(options)
  assertStringOption(options, 'glob')

  if (options.glob !== undefined && mode !== 'dir') {
    throw new Error('--glob can only be used with --dir')
  }

  const common = resolveCommonOptions(options)
  const failOnFindings = Boolean(options['fail-on-findings'])

  let findingCount = 0

  if (mode === 'file') {
    const { inputPath, summary } = await scanLocalTextFile({
      inputPath: options.in,
      ...common,
    })
    findingCount = summary.findingCount
    printJson({
      inputPath,
      ...summary,
    })
  } else if (mode === 'stdin') {
    const stdinBuffer = await readStdinBuffer(common.maxBytes)
    const { summary } = await scanTextContent({
      content: stdinBuffer,
      ...common,
    })
    findingCount = summary.findingCount
    printJson({
      source: 'stdin',
      ...summary,
    })
  } else {
    const result = await scanLocalDirectory({
      inputDir: options.dir,
      glob: typeof options.glob === 'string' ? options.glob.trim() : undefined,
      ...common,
    })
    findingCount = result.findingCount
    printJson(result)
  }

  if (failOnFindings && findingCount > 0) {
    process.exitCode = 2
  }
}

async function runRedact(options, positionals) {
  assertAllowedFlags(options, REDACT_ALLOWED_FLAGS, positionals)
  const mode = resolveSourceMode(options)
  assertStringOption(options, 'out')
  assertStringOption(options, 'out-dir')
  assertStringOption(options, 'glob')

  if (options.glob !== undefined && mode !== 'dir') {
    throw new Error('--glob can only be used with --dir')
  }
  if (options['stats-stderr'] && mode !== 'stdin') {
    throw new Error('--stats-stderr can only be used with --stdin')
  }

  const common = resolveCommonOptions(options)
  const overwrite = Boolean(options.overwrite || options.force)

  if (mode === 'file') {
    if (options['out-dir'] !== undefined) {
      throw new Error('Use --out <file> (not --out-dir) with --in <file>')
    }
    if (!options.out || typeof options.out !== 'string') {
      throw new Error('Missing --out <file>')
    }

    printJson(
      await redactLocalTextFile({
        inputPath: options.in,
        outputPath: options.out,
        ...common,
        overwrite,
      }),
    )
    return
  }

  if (mode === 'stdin') {
    if (options.out !== undefined || options['out-dir'] !== undefined) {
      throw new Error('--out and --out-dir cannot be used with --stdin')
    }

    const stdinBuffer = await readStdinBuffer(common.maxBytes)
    const { output, ...summary } = await redactTextContent({
      content: stdinBuffer,
      ...common,
    })

    // Write ONLY raw redacted text to stdout after redaction fully succeeds
    process.stdout.write(output)
    if (options['stats-stderr']) {
      process.stderr.write(`${JSON.stringify(summary, null, 2)}\n`)
    }
    return
  }

  if (options.out !== undefined) {
    throw new Error('Use --out-dir <dir> (not --out) with --dir <dir>')
  }
  if (!options['out-dir'] || typeof options['out-dir'] !== 'string') {
    throw new Error('Missing --out-dir <dir>')
  }

  printJson(
    await redactLocalDirectory({
      inputDir: options.dir,
      outputDir: options['out-dir'],
      glob: typeof options.glob === 'string' ? options.glob.trim() : undefined,
      ...common,
      overwrite,
    }),
  )
}

async function printRulePacks() {
  printJson(await listRulePacks())
}

function printHelp() {
  process.stdout.write(`MaskRail CLI v${pkg.version}

Usage:
  maskrail scan --in <file> | --stdin | --dir <dir> [options]
  maskrail redact --in <file> --out <file> | --stdin [--stats-stderr] | --dir <dir> --out-dir <dir> [options]
  maskrail rule-packs
  maskrail --version

Options:
  --glob <pattern>            Filter relative file paths in --dir mode
  --config <file.json>        Load a declarative JSON config file
  --no-config                 Disable automatic config discovery in cwd
  --fail-on-findings          Exit 2 when scan finds matches >= --min-risk
  --min-risk <low|medium|high> Filter findings by minimum risk level
  --max-bytes <n>             Max UTF-8 input size in bytes (default 10 MiB, hard cap 50 MiB)
  --packs <csv>               Explicit comma-separated rule pack IDs
  --locale <tag>              BCP 47 locale for default regional PII packs
  --region <csv>              Region codes (e.g. CN,US,EU,UK)
  --roots <dir1:dir2>         Allowed directory boundaries (overrides MASKRAIL_ALLOWED_ROOTS)
  --overwrite                 Allow replacing existing output files
  --stats-stderr              Write redaction summary JSON to stderr in --stdin mode

Exit codes: 0 clean, 2 findings (--fail-on-findings), 1 error.
Raw findings are never printed in summaries or errors.
`)
}

async function main() {
  const { command, options, positionals } = parseArgs(process.argv.slice(2))
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp()
    return
  }
  if (command === '--version' || command === '-v' || command === 'version') {
    process.stdout.write(`${pkg.version}\n`)
    return
  }
  if (command === 'scan') {
    await runScan(options, positionals)
    return
  }
  if (command === 'redact') {
    await runRedact(options, positionals)
    return
  }
  if (command === 'rule-packs') {
    await printRulePacks()
    return
  }
  throw new Error(`Unknown command: ${command}`)
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
