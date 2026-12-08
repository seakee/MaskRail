#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import {
  getAllowedRootsFromEnv,
  getPackIdsFromArray,
  getRegionsFromArray,
  listRulePacks as listLocalRulePacks,
  redactLocalTextFile,
  scanLocalTextFile,
} from '@maskrail/local-files'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0]

const allowedRoots = getAllowedRootsFromEnv()

class RpcError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function textResult(value, isError = false) {
  const payload = {
    content: [
      {
        type: 'text',
        text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
      },
    ],
  }
  if (isError) {
    payload.isError = true
  }
  return payload
}

function negotiateProtocolVersion(requestedVersion) {
  if (typeof requestedVersion === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)) {
    return requestedVersion
  }
  return LATEST_PROTOCOL_VERSION
}

async function scanFile(args = {}) {
  if (!args || typeof args.inputPath !== 'string' || !args.inputPath.trim()) {
    throw new Error('scan_file requires a non-empty inputPath')
  }
  const { inputPath, summary } = await scanLocalTextFile({
    inputPath: args.inputPath,
    rulePackIds: getPackIdsFromArray(args.rulePackIds),
    locale: typeof args.locale === 'string' ? args.locale : undefined,
    regions: getRegionsFromArray(args.regions),
    allowedRoots,
  })
  return textResult({
    inputPath,
    ...summary,
  })
}

async function redactFile(args = {}) {
  if (!args || typeof args.inputPath !== 'string' || !args.inputPath.trim()) {
    throw new Error('redact_file requires a non-empty inputPath')
  }
  if (typeof args.outputPath !== 'string' || !args.outputPath.trim()) {
    throw new Error('redact_file requires a non-empty outputPath')
  }
  return textResult(
    await redactLocalTextFile({
      inputPath: args.inputPath,
      outputPath: args.outputPath,
      rulePackIds: getPackIdsFromArray(args.rulePackIds),
      locale: typeof args.locale === 'string' ? args.locale : undefined,
      regions: getRegionsFromArray(args.regions),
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
    description: 'Scan a local UTF-8 text file for sensitive values. Raw file contents and matched values are never returned.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        inputPath: { type: 'string', description: 'Local file path to scan.' },
        rulePackIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional rule pack IDs. Overrides locale/regions defaults when provided.',
        },
        locale: {
          type: 'string',
          description: 'Optional BCP 47 locale (e.g. "zh-CN", "en-US", "en") used to select default regional PII packs.',
        },
        regions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional region codes (e.g. ["CN", "US", "EU", "UK"]) to activate specific regional PII packs alongside global packs.',
        },
      },
      required: ['inputPath'],
    },
  },
  {
    name: 'redact_file',
    title: 'Redact Local File',
    description: 'Redact a local UTF-8 text file into a separate sanitized output file. Only summary metadata and outputPath are returned.',
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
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
          description: 'Optional rule pack IDs. Overrides locale/regions defaults when provided.',
        },
        locale: {
          type: 'string',
          description: 'Optional BCP 47 locale (e.g. "zh-CN", "en-US", "en") used to select default regional PII packs.',
        },
        regions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional region codes (e.g. ["CN", "US", "EU", "UK"]) to activate specific regional PII packs alongside global packs.',
        },
      },
      required: ['inputPath', 'outputPath'],
    },
  },
  {
    name: 'list_rule_packs',
    title: 'List Rule Packs',
    description: 'List built-in MaskRail rule packs including scope (global/regional), regions, and locales without accessing any user files.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
]

async function handleToolCall(params) {
  const { name, arguments: args } = params ?? {}
  if (name !== 'scan_file' && name !== 'redact_file' && name !== 'list_rule_packs') {
    throw new RpcError(-32602, `Unknown tool: ${String(name)}`)
  }
  try {
    if (name === 'scan_file') {
      return await scanFile(args)
    }
    if (name === 'redact_file') {
      return await redactFile(args)
    }
    return await listRulePacks()
  } catch (error) {
    return textResult(error instanceof Error ? error.message : String(error), true)
  }
}

async function handleRequest(message) {
  switch (message.method) {
    case 'initialize':
      return {
        protocolVersion: negotiateProtocolVersion(message.params?.protocolVersion),
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'maskrail-mcp',
          version: pkg.version,
        },
      }
    case 'tools/list':
      return { tools }
    case 'tools/call':
      return handleToolCall(message.params)
    case 'ping':
      return {}
    default:
      throw new RpcError(-32601, `Method not found: ${String(message.method)}`)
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
  } catch (error) {
    send({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32700,
        message: error instanceof Error ? error.message : 'Parse error',
      },
    })
    return
  }

  if (message.id === undefined || message.id === null) {
    return
  }

  try {
    const result = await handleRequest(message)
    send({ jsonrpc: '2.0', id: message.id, result })
  } catch (error) {
    const code = error instanceof RpcError ? error.code : -32603
    send({
      jsonrpc: '2.0',
      id: message.id,
      error: {
        code,
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }
})

lines.on('close', () => {
  process.exitCode = 0
})
