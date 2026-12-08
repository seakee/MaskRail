import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const __dirname = dirname(fileURLToPath(import.meta.url))
const MCP_ENTRY = resolve(__dirname, './index.js')

const tempDirs: string[] = []

async function makeTempDir() {
  const root = await mkdtemp(join(tmpdir(), 'maskrail-mcp-test-'))
  tempDirs.push(root)
  return root
}

interface JsonRpcResponse {
  jsonrpc: string
  id: number | string | null
  result?: Record<string, unknown>
  error?: { code: number; message: string }
}

function runMcpSession(
  requests: Array<Record<string, unknown> | string>,
  env: NodeJS.ProcessEnv = {},
): Promise<JsonRpcResponse[]> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [MCP_ENTRY], {
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', rejectPromise)
    child.on('close', (code) => {
      if (code !== 0) {
        rejectPromise(new Error(`MCP process exited with ${code}: ${stderr}`))
        return
      }
      const parsed = stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line) as JsonRpcResponse)
      resolvePromise(parsed)
    })

    for (const item of requests) {
      const payload = typeof item === 'string' ? item : JSON.stringify(item)
      child.stdin.write(`${payload}\n`)
    }
    child.stdin.end()
  })
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('@maskrail/mcp stdio JSON-RPC integration', () => {
  it('negotiates supported protocol versions and exposes tool metadata with annotations', async () => {
    const responses = await runMcpSession([
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
      },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'ping' },
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'initialize',
        params: { protocolVersion: '1999-01-01', capabilities: {} },
      },
    ])

    const byId = new Map(responses.map((r) => [r.id, r]))
    expect(byId.get(1)?.result).toMatchObject({
      protocolVersion: '2024-11-05',
      serverInfo: { name: 'maskrail-mcp', version: '0.2.0' },
    })
    expect(byId.get(2)?.result).toEqual({})

    const tools = (byId.get(3)?.result as { tools: Array<{ name: string; annotations?: Record<string, boolean> }> }).tools
    expect(tools.map((t) => t.name)).toEqual(['scan_file', 'redact_file', 'list_rule_packs'])
    expect(tools[0].annotations?.readOnlyHint).toBe(true)
    expect(tools[1].annotations?.readOnlyHint).toBe(false)
    expect(tools[2].annotations?.openWorldHint).toBe(false)

    // Unknown requested protocol version falls back to latest supported version
    expect(byId.get(4)?.result?.protocolVersion).toBe('2025-11-25')
  })

  it('scans and redacts files within MASKRAIL_ALLOWED_ROOTS, returns isError on boundary violations, and never leaks raw secrets', async () => {
    const dir = await makeTempDir()
    const allowed = join(dir, 'allowed')
    const outside = join(dir, 'outside')
    await mkdir(allowed)
    await mkdir(outside)

    const secretToken = 'mr_demo_token_998877665544'
    const input = join(allowed, 'incident.log')
    const output = join(allowed, 'incident.sanitized.log')
    const outsideFile = join(outside, 'blocked.log')

    await writeFile(
      input,
      `Authorization: Bearer ${secretToken}\nEmail: alice@example.com\n`,
      'utf8',
    )
    await writeFile(outsideFile, 'Authorization: Bearer secret_outside_123456', 'utf8')

    const responses = await runMcpSession(
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: input } },
        },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'redact_file', arguments: { inputPath: input, outputPath: output } },
        },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: outsideFile } },
        },
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'list_rule_packs', arguments: {} },
        },
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'unknown/method',
        },
      ],
      { MASKRAIL_ALLOWED_ROOTS: allowed },
    )

    const rawSerialized = JSON.stringify(responses)
    expect(rawSerialized).not.toContain(secretToken)
    expect(rawSerialized).not.toContain('alice@example.com')

    const byId = new Map(responses.map((r) => [r.id, r]))

    const scanResult = byId.get(1)?.result as { content: Array<{ text: string }>; isError?: boolean }
    expect(scanResult.isError).toBeUndefined()
    expect(JSON.parse(scanResult.content[0].text)).toMatchObject({ findingCount: 2 })

    const redactResult = byId.get(2)?.result as { content: Array<{ text: string }>; isError?: boolean }
    expect(redactResult.isError).toBeUndefined()
    expect(JSON.parse(redactResult.content[0].text)).toMatchObject({ appliedFindingCount: 2, outputPath: output })

    const sanitized = await readFile(output, 'utf8')
    expect(sanitized).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(sanitized).not.toContain(secretToken)

    // Tool-level boundary violation returns standard MCP isError: true rather than JSON-RPC crash
    const blockedResult = byId.get(3)?.result as { content: Array<{ text: string }>; isError?: boolean }
    expect(blockedResult.isError).toBe(true)
    expect(blockedResult.content[0].text).toContain('outside MASKRAIL_ALLOWED_ROOTS')

    const packsResult = byId.get(4)?.result as { content: Array<{ text: string }> }
    const packsPayload = JSON.parse(packsResult.content[0].text) as {
      rulePacks: Array<{ id: string; scope: string; regions: string[] }>
    }
    expect(packsPayload.rulePacks.length).toBe(16)
    expect(packsPayload.rulePacks.some((p) => p.id === 'pii-us' && p.scope === 'regional' && p.regions.includes('US'))).toBe(true)

    // Unknown RPC method returns JSON-RPC -32601
    expect(byId.get(5)?.error?.code).toBe(-32601)
  })

  it('supports locale and regions overrides in scan_file', async () => {
    const dir = await makeTempDir()
    const sample = join(dir, 'regional.log')
    await writeFile(sample, 'order_ref=13800138000\nssn=123-45-6789\n', 'utf8')

    const responses = await runMcpSession(
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, locale: 'en' } },
        },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, regions: ['CN', 'US'] } },
        },
      ],
      { MASKRAIL_ALLOWED_ROOTS: dir },
    )

    const byId = new Map(responses.map((r) => [r.id, r]))
    const enText = (byId.get(1)?.result as { content: Array<{ text: string }> }).content[0].text
    const enParsed = JSON.parse(enText) as { rules: Array<{ name: string }> }
    expect(enParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(true)
    expect(enParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(false)

    const multiText = (byId.get(2)?.result as { content: Array<{ text: string }> }).content[0].text
    const multiParsed = JSON.parse(multiText) as { rules: Array<{ name: string }> }
    expect(multiParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(true)
    expect(multiParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(true)
  })
})
