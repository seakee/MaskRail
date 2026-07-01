#!/usr/bin/env node
import {
  getPackIdsFromCsv,
  listRulePacks,
  redactLocalTextFile,
  scanLocalTextFile,
} from '../../local-files/src/index.js'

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

async function scanFile(options) {
  if (!options.in) {
    throw new Error('Missing --in <file>')
  }
  const { inputPath, summary } = await scanLocalTextFile({
    inputPath: options.in,
    rulePackIds: getPackIdsFromCsv(options.packs),
  })
  printJson({
    inputPath,
    ...summary,
  })
}

async function redactFile(options) {
  if (!options.in) {
    throw new Error('Missing --in <file>')
  }
  if (!options.out) {
    throw new Error('Missing --out <file>')
  }

  printJson(
    await redactLocalTextFile({
      inputPath: options.in,
      outputPath: options.out,
      rulePackIds: getPackIdsFromCsv(options.packs),
      overwrite: Boolean(options.overwrite || options.force),
    }),
  )
}

async function printRulePacks() {
  printJson(await listRulePacks())
}

function printHelp() {
  process.stdout.write(`MaskRail CLI

Usage:
  maskrail scan --in <file> [--packs general,ai-api]
  maskrail redact --in <file> --out <file> [--packs general,ai-api] [--overwrite]
  maskrail rule-packs

Raw findings are never printed. Redaction refuses to overwrite existing output files unless --overwrite is passed.
`)
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2))
  if (!command || command === 'help' || command === '--help') {
    printHelp()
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
