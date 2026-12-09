#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import {
  getAllowedRootsFromEnv,
  listRulePacks as listLocalRulePacks,
  normalizeMinRisk,
  redactLocalDirectory,
  redactLocalTextFile,
  scanLocalDirectory,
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

function assertObjectArgs(args, toolName) {
  if (args === undefined) {
    return {}
  }
  if (typeof args !== 'object' || args === null || Array.isArray(args)) {
    throw new Error(`${toolName} requires an object arguments payload`)
  }
  const allowedKeys = TOOL_ALLOWED_KEYS.get(toolName)
  if (allowedKeys) {
    for (const key of Object.keys(args)) {
      if (!allowedKeys.has(key)) {
        throw new Error(`Unknown parameter "${key}" for ${toolName}`)
      }
    }
  }
  return args
}

function parseOptionalString(args, fieldName) {
  if (args[fieldName] === undefined) {
    return undefined
  }
  if (typeof args[fieldName] !== 'string' || !args[fieldName].trim()) {
    throw new Error(`${fieldName} must be a non-empty string when provided`)
  }
  return args[fieldName].trim()
}

function parseOptionalMaxBytes(args) {
  if (args.maxBytes === undefined) {
    return undefined
  }
  if (typeof args.maxBytes !== 'number' || !Number.isSafeInteger(args.maxBytes) || args.maxBytes < 1) {
    throw new Error('maxBytes must be a positive integer when provided')
  }
  return args.maxBytes
}

function parseOptionalMinRisk(args) {
  if (args.minRisk === undefined) {
    return undefined
  }
  return normalizeMinRisk(args.minRisk)
}

function parseOptionalOverwrite(args) {
  if (args.overwrite === undefined) {
    return false
  }
  if (typeof args.overwrite !== 'boolean') {
    throw new Error('overwrite must be a boolean when provided')
  }
  return args.overwrite
}

function parseOptionalStringArray(args, fieldName, { uppercase = false } = {}) {
  if (args[fieldName] === undefined) {
    return undefined
  }
  if (!Array.isArray(args[fieldName]) || args[fieldName].length === 0) {
    throw new Error(`${fieldName} must be a non-empty array of strings when provided`)
  }
  const normalized = []
  for (const item of args[fieldName]) {
    if (typeof item !== 'string' || !item.trim()) {
      throw new Error(`${fieldName} entries must be non-empty strings`)
    }
    normalized.push(uppercase ? item.trim().toUpperCase() : item.trim())
  }
  return normalized
}

function parseCommonOptions(args) {
  return {
    rulePackIds: parseOptionalStringArray(args, 'rulePackIds'),
    locale: parseOptionalString(args, 'locale'),
    regions: parseOptionalStringArray(args, 'regions', { uppercase: true }),
    configPath: parseOptionalString(args, 'configPath'),
    maxBytes: parseOptionalMaxBytes(args),
    minRisk: parseOptionalMinRisk(args),
    allowedRoots,
    // Security invariant: MCP NEVER silently auto-discovers untrusted workspace configs
    allowAutoDiscovery: false,
  }
}

async function scanFile(rawArgs = {}) {
  const args = assertObjectArgs(rawArgs, 'scan_file')
  if (typeof args.inputPath !== 'string' || !args.inputPath.trim()) {
    throw new Error('scan_file requires a non-empty inputPath')
  }
  const { inputPath, summary } = await scanLocalTextFile({
    inputPath: args.inputPath,
    ...parseCommonOptions(args),
  })
  return textResult({
    inputPath,
    ...summary,
  })
}

async function redactFile(rawArgs = {}) {
  const args = assertObjectArgs(rawArgs, 'redact_file')
  if (typeof args.inputPath !== 'string' || !args.inputPath.trim()) {
    throw new Error('redact_file requires a non-empty inputPath')
  }
  if (typeof args.outputPath !== 'string' || !args.outputPath.trim()) {
    throw new Error('redact_file requires a non-empty outputPath')
  }
  return textResult(
    await redactLocalTextFile({
      inputPath: args.inputPath,
      outputPath: args.outputPath,
      ...parseCommonOptions(args),
      overwrite: parseOptionalOverwrite(args),
    }),
  )
}

async function scanDirectory(rawArgs = {}) {
  const args = assertObjectArgs(rawArgs, 'scan_directory')
  if (typeof args.inputDir !== 'string' || !args.inputDir.trim()) {
    throw new Error('scan_directory requires a non-empty inputDir')
  }
  return textResult(
    await scanLocalDirectory({
      inputDir: args.inputDir,
      glob: parseOptionalString(args, 'glob'),
      ...parseCommonOptions(args),
    }),
  )
}

async function redactDirectory(rawArgs = {}) {
  const args = assertObjectArgs(rawArgs, 'redact_directory')
  if (typeof args.inputDir !== 'string' || !args.inputDir.trim()) {
    throw new Error('redact_directory requires a non-empty inputDir')
  }
  if (typeof args.outputDir !== 'string' || !args.outputDir.trim()) {
    throw new Error('redact_directory requires a non-empty outputDir')
  }
  return textResult(
    await redactLocalDirectory({
      inputDir: args.inputDir,
      outputDir: args.outputDir,
      glob: parseOptionalString(args, 'glob'),
      ...parseCommonOptions(args),
      overwrite: parseOptionalOverwrite(args),
    }),
  )
}

async function listRulePacks(rawArgs = {}) {
  assertObjectArgs(rawArgs, 'list_rule_packs')
  return textResult(await listLocalRulePacks())
}

const commonScanProperties = {
  rulePackIds: {
    type: 'array',
    minItems: 1,
    items: { type: 'string', minLength: 1 },
    description: 'Optional rule pack IDs. Overrides locale/regions defaults when provided.',
  },
  locale: {
    type: 'string',
    description: 'Optional BCP 47 locale (e.g. "zh-CN", "en-US", "en") used to select default regional PII packs.',
  },
  regions: {
    type: 'array',
    minItems: 1,
    items: { type: 'string', minLength: 1 },
    description: 'Optional region codes (e.g. ["CN", "US", "EU", "UK"]) to activate specific regional PII packs alongside global packs.',
  },
  configPath: {
    type: 'string',
    description:
      'Optional explicit path to a declarative .json MaskRail config file (bounded by MASKRAIL_ALLOWED_ROOTS). Workspace configs are never auto-discovered.',
  },
  maxBytes: {
    type: 'integer',
    minimum: 1,
    description: 'Optional maximum UTF-8 file size in bytes (default 10 MiB, hard cap 50 MiB).',
  },
  minRisk: {
    type: 'string',
    enum: ['low', 'medium', 'high'],
    description: 'Optional minimum risk level to include in findings and redaction.',
  },
}

const tools = [
  {
    name: 'scan_file',
    title: 'Scan Local File',
    description:
      'Scan a single local UTF-8 text file for secrets, credentials, and regional PII without modifying disk. Use this before redact_file to inspect risk findings without writing output; use scan_directory for directory trees and list_rule_packs to discover valid rulePackIds. Returns only JSON summary metadata (inputPath, findingCount, risks, rule hit counts, allowlistedCount, config metadata)—never raw file contents or matched secret values. Fails if inputPath escapes MASKRAIL_ALLOWED_ROOTS, is a symlink/binary/invalid UTF-8, or exceeds maxBytes (default 10 MiB, max 50 MiB); rulePackIds overrides locale/regions and configPath is never auto-discovered.',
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
        ...commonScanProperties,
      },
      required: ['inputPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'redact_file',
    title: 'Redact Local File',
    description:
      'Redact secrets, credentials, and regional PII in a single local UTF-8 text file and write a sanitized copy to a separate outputPath without modifying inputPath. Use scan_file for read-only inspection, redact_directory for directory trees, or list_rule_packs to discover valid rulePackIds. Returns only JSON summary metadata (inputPath, outputPath, findingCount, appliedFindingCount, risks, rule hit counts, config metadata)—never raw secret values. Fails if outputPath already exists unless overwrite is true, if paths escape MASKRAIL_ALLOWED_ROOTS, or if inputPath is a symlink, binary, invalid UTF-8, or exceeds maxBytes (default 10 MiB, max 50 MiB); rulePackIds overrides locale/regions and configPath is never auto-discovered.',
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
        ...commonScanProperties,
      },
      required: ['inputPath', 'outputPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'scan_directory',
    title: 'Scan Local Directory',
    description:
      'Recursively scan local UTF-8 text files under inputDir for secrets, credentials, and regional PII without writing to disk. Use this before redact_directory to preview directory findings, use scan_file for a single file, and call list_rule_packs to discover valid rulePackIds. Skips symlinks, .git, node_modules, binary, invalid UTF-8, and files exceeding maxBytes (default 10 MiB, max 50 MiB), returning only JSON counts (scannedFiles, filesWithFindings, skipped counts, findingCount, risks, rule hit counts, per-file summaries)—never raw contents or secret values. Fails if inputDir or explicit configPath escapes MASKRAIL_ALLOWED_ROOTS; glob filters relative POSIX paths and rulePackIds overrides locale/regions.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        inputDir: { type: 'string', description: 'Local directory path to scan recursively.' },
        glob: {
          type: 'string',
          description: 'Optional glob pattern matching relative POSIX file paths (supports *, **, ?, and single-level {a,b}).',
        },
        ...commonScanProperties,
      },
      required: ['inputDir'],
      additionalProperties: false,
    },
  },
  {
    name: 'redact_directory',
    title: 'Redact Local Directory',
    description:
      'Recursively redact secrets, credentials, and regional PII across UTF-8 text files from inputDir into a separate outputDir without modifying source files. Use scan_directory for read-only preview, redact_file for a single file, or list_rule_packs to discover valid rulePackIds. Skips symlinks, .git, node_modules, outputDir itself, binary, invalid UTF-8, and files exceeding maxBytes (default 10 MiB, max 50 MiB), returning only JSON summary metadata (scannedFiles, writtenFiles, skipped counts, findingCount, appliedFindingCount, risks, rule hit counts, output paths)—never raw secret values. Fails on existing destination files unless overwrite is true or if paths/explicit configPath escape MASKRAIL_ALLOWED_ROOTS; glob filters relative POSIX paths and rulePackIds overrides locale/regions.',
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        inputDir: { type: 'string', description: 'Local directory path to scan and redact.' },
        outputDir: { type: 'string', description: 'Separate local directory path for sanitized output files.' },
        glob: {
          type: 'string',
          description: 'Optional glob pattern matching relative POSIX file paths (supports *, **, ?, and single-level {a,b}).',
        },
        overwrite: {
          type: 'boolean',
          description: 'Allow replacing existing files in outputDir. Defaults to false.',
        },
        ...commonScanProperties,
      },
      required: ['inputDir', 'outputDir'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_rule_packs',
    title: 'List Rule Packs',
    description:
      'List all built-in MaskRail rule packs (global security and regional PII) with pack IDs, scope, regions, locales, and rule counts without accessing any user files. Call this before scan_file, redact_file, scan_directory, or redact_directory when you need exact rulePackIds or supported region codes instead of guessing.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
]

const TOOL_ALLOWED_KEYS = new Map(
  tools.map((tool) => [tool.name, new Set(Object.keys(tool.inputSchema.properties ?? {}))]),
)

const TOOL_HANDLERS = {
  scan_file: scanFile,
  redact_file: redactFile,
  scan_directory: scanDirectory,
  redact_directory: redactDirectory,
  list_rule_packs: listRulePacks,
}

async function handleToolCall(params) {
  const { name, arguments: args } = params ?? {}
  const handler = typeof name === 'string' ? TOOL_HANDLERS[name] : undefined
  if (!handler) {
    throw new RpcError(-32602, `Unknown tool: ${String(name)}`)
  }
  try {
    return await handler(args)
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
  try {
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

    if (typeof message !== 'object' || message === null || Array.isArray(message)) {
      send({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32600,
          message: 'Invalid Request',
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
  } catch (error) {
    send({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }
})

lines.on('close', () => {
  process.exitCode = 0
})
