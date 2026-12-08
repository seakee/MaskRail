#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import {
  getAllowedRootsFromEnv,
  getPackIdsFromCsv,
  listRulePacks,
  redactLocalTextFile,
  scanLocalTextFile,
} from '@maskrail/local-files'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

function parseArgs(argv) {
  const normalizedArgv = argv[0] === '--' ? argv.slice(1) : argv
  const [command, ...rest] = normalizedArgv
  const options = {}
  for (let index = 0; index < rest.length; index += 1) {
    const item = rest[index]
    if (!item.startsWith('--')) {
      continue
    }
    const key = item.slice(2)
    const value = rest[index + 1]
    if (!value || value.startsWith('--')) {
      options[key] = true
      continue
    }
    options[key] = value
    index += 1
  }
  return { command, options }
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

function resolveAllowedRoots(options) {
  if (typeof options.roots === 'string' && options.roots.trim()) {
    return getAllowedRootsFromEnv(options.roots)
  }
  return getAllowedRootsFromEnv()
}

async function scanFile(options) {
  if (!options.in || typeof options.in !== 'string') {
    throw new Error('Missing --in <file>')
  }
  const { inputPath, summary } = await scanLocalTextFile({
    inputPath: options.in,
    rulePackIds: getPackIdsFromCsv(options.packs),
    allowedRoots: resolveAllowedRoots(options),
  })
  printJson({
    inputPath,
    ...summary,
  })
}

async function redactFile(options) {
  if (!options.in || typeof options.in !== 'string') {
    throw new Error('Missing --in <file>')
  }
  if (!options.out || typeof options.out !== 'string') {
    throw new Error('Missing --out <file>')
  }

  printJson(
    await redactLocalTextFile({
      inputPath: options.in,
      outputPath: options.out,
      rulePackIds: getPackIdsFromCsv(options.packs),
      allowedRoots: resolveAllowedRoots(options),
      overwrite: Boolean(options.overwrite || options.force),
    }),
  )
}

async function printRulePacks() {
  printJson(await listRulePacks())
}

function printHelp() {
  process.stdout.write(`MaskRail CLI v${pkg.version}

Usage:
  maskrail scan --in <file> [--packs general,ai-api] [--roots <dir1:dir2>]
  maskrail redact --in <file> --out <file> [--packs general,ai-api] [--roots <dir1:dir2>] [--overwrite]
  maskrail rule-packs
  maskrail --version

Raw findings are never printed. Redaction refuses to overwrite the input file or existing output files unless --overwrite is passed.
`)
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2))
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp()
    return
  }
  if (command === '--version' || command === '-v' || command === 'version') {
    process.stdout.write(`${pkg.version}\n`)
    return
  }
  if (command === 'scan') {
    await scanFile(options)
    return
  }
  if (command === 'redact') {
    await redactFile(options)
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
