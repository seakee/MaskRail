#!/usr/bin/env node
import { createInterface } from 'node:readline'
import {
  getAllowedRootsFromEnv,
  getPackIdsFromArray,
  listRulePacks as listLocalRulePacks,
  redactLocalTextFile,
  scanLocalTextFile,
} from '../../local-files/src/index.js'

const protocolVersion = '2025-11-25'
const allowedRoots = getAllowedRootsFromEnv()

function textResult(value) {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(value, null, 2),
      },
    ],
  }
}

async function scanFile(args = {}) {
  if (!args.inputPath) {
    throw new Error('scan_file requires inputPath')
  }
  const { inputPath, summary } = await scanLocalTextFile({
    inputPath: args.inputPath,
    rulePackIds: getPackIdsFromArray(args.rulePackIds),
    allowedRoots,
  })
  return textResult({
    inputPath,
    ...summary,
  })
}

async function redactFile(args = {}) {
  if (!args.inputPath) {
    throw new Error('redact_file requires inputPath')
  }
  if (!args.outputPath) {
    throw new Error('redact_file requires outputPath')
  }
  return textResult(
    await redactLocalTextFile({
      inputPath: args.inputPath,
      outputPath: args.outputPath,
      rulePackIds: getPackIdsFromArray(args.rulePackIds),
      allowedRoots,
      overwrite: Boolean(args.overwrite),
    }),
  )
}

async function listRulePacks() {
  return textResult(await listLocalRulePacks())
}

const tools = [
  {
    name: 'scan_file',
    title: 'Scan Local File',
    description: 'Scan a local UTF-8 text file for sensitive values. The raw file contents and raw findings are not returned.',
    inputSchema: {
      type: 'object',
      properties: {
        inputPath: { type: 'string', description: 'Local file path to scan.' },
        rulePackIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional rule pack IDs. Defaults to built-in default-enabled packs.',
        },
      },
      required: ['inputPath'],
    },
  },
  {
    name: 'redact_file',
    title: 'Redact Local File',
    description: 'Redact a local UTF-8 text file into another local file. Only summary metadata and outputPath are returned.',
    inputSchema: {
      type: 'object',
      properties: {
        inputPath: { type: 'string', description: 'Local file path to redact.' },
        outputPath: { type: 'string', description: 'Local file path for sanitized output.' },
        overwrite: {
          type: 'boolean',
          description: 'Allow replacing an existing outputPath. Defaults to false.',
        },
        rulePackIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional rule pack IDs. Defaults to built-in default-enabled packs.',
        },
      },
      required: ['inputPath', 'outputPath'],
    },
  },
  {
    name: 'list_rule_packs',
    title: 'List Rule Packs',
    description: 'List built-in MaskRail rule packs without exposing sensitive content.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
]

async function handleRequest(message) {
  switch (message.method) {
    case 'initialize':
      return {
        protocolVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'maskrail-mcp',
          version: '0.1.0',
        },
      }
    case 'tools/list':
      return { tools }
    case 'tools/call': {
      const { name, arguments: args } = message.params ?? {}
      if (name === 'scan_file') {
        return scanFile(args)
      }
      if (name === 'redact_file') {
        return redactFile(args)
      }
      if (name === 'list_rule_packs') {
        return listRulePacks()
      }
      throw new Error(`Unknown tool: ${name}`)
    }
    case 'ping':
      return {}
    default:
      throw new Error(`Unsupported method: ${message.method}`)
  }
}

function send(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`)
}

const lines = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})

lines.on('line', async (line) => {
  if (!line.trim()) {
    return
  }
  let message
  try {
    message = JSON.parse(line)
    if (message.id === undefined || message.id === null) {
      return
    }
    const result = await handleRequest(message)
    send({ jsonrpc: '2.0', id: message.id, result })
  } catch (error) {
    send({
      jsonrpc: '2.0',
      id: message?.id ?? null,
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }
})
