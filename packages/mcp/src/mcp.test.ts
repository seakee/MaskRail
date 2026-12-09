import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { sha256FindingValue } from '../../local-files/src/index.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const MCP_ENTRY = resolve(__dirname, './index.js')

const tempDirs: string[] = []

function makeSyntheticBearer(suffix = '998877665544') {
  return ['mr', 'demo', 'token', suffix].join('_')
}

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
  options: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
): Promise<JsonRpcResponse[]> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [MCP_ENTRY], {
      env: { ...process.env, ...options.env },
      cwd: options.cwd,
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

interface ToolCallResultPayload {
  content: Array<{ text: string }>
  isError?: boolean
}

function readToolResult(response: JsonRpcResponse | undefined): ToolCallResultPayload {
  if (!response?.result || !Array.isArray(response.result.content)) {
    throw new Error('Missing MCP tool result content')
  }
  return {
    content: response.result.content as Array<{ text: string }>,
    isError: typeof response.result.isError === 'boolean' ? response.result.isError : undefined,
  }
}

function readToolJson<T>(response: JsonRpcResponse | undefined): T {
  const tool = readToolResult(response)
  expect(tool.isError).toBeUndefined()
  return JSON.parse(tool.content[0].text) as T
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('@maskrail/mcp stdio JSON-RPC integration', () => {
  it('negotiates supported protocol versions and exposes path-only tools with annotations and schemas', async () => {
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
      serverInfo: { name: 'maskrail-mcp', version: '0.5.3' },
    })
    expect(byId.get(2)?.result).toEqual({})

    const listResult = byId.get(3)?.result
    if (!listResult || !Array.isArray(listResult.tools)) {
      throw new Error('Expected tools/list response')
    }
    const tools = listResult.tools as Array<{
      name: string
      description?: string
      annotations?: Record<string, boolean>
      inputSchema?: { properties?: Record<string, unknown> }
    }>
    expect(tools.map((t) => t.name)).toEqual([
      'scan_file',
      'redact_file',
      'scan_directory',
      'redact_directory',
      'list_rule_packs',
    ])
    expect(tools[0].annotations?.readOnlyHint).toBe(true)
    expect(tools[1].annotations?.readOnlyHint).toBe(false)
    expect(tools[2].annotations?.readOnlyHint).toBe(true)
    expect(tools[3].annotations?.readOnlyHint).toBe(false)
    expect(tools[4].annotations?.openWorldHint).toBe(false)
    for (const tool of tools) {
      expect(tool.description?.length ?? 0).toBeGreaterThan(80)
    }
    expect(tools[1].description).toContain('scan_file')
    expect(tools[1].description).toContain('redact_directory')
    expect(tools[1].description).toContain('overwrite')
    expect(tools[4].description).toContain('rulePackIds')

    // Verify optional configPath, maxBytes, minRisk, and glob schema fields
    expect(tools[0].inputSchema?.properties).toHaveProperty('configPath')
    expect(tools[0].inputSchema?.properties).toHaveProperty('maxBytes')
    expect(tools[0].inputSchema?.properties).toHaveProperty('minRisk')
    expect(tools[2].inputSchema?.properties).toHaveProperty('glob')
    expect(tools[3].inputSchema?.properties).toHaveProperty('glob')

    // Zero raw text input fields across all tools
    for (const tool of tools) {
      expect(tool.inputSchema?.properties).not.toHaveProperty('text')
      expect(tool.inputSchema?.properties).not.toHaveProperty('content')
    }

    // Unknown requested protocol version falls back to latest supported version
    expect(byId.get(4)?.result?.protocolVersion).toBe('2025-11-25')
  })

  it('scans and redacts files within MASKRAIL_ALLOWED_ROOTS, returns isError on boundary violations, and never leaks raw secrets', async () => {
    const dir = await makeTempDir()
    const allowed = join(dir, 'allowed')
    const outside = join(dir, 'outside')
    await mkdir(allowed)
    await mkdir(outside)

    const secretToken = makeSyntheticBearer()
    const outsideToken = makeSyntheticBearer('outside123456')
    const input = join(allowed, 'incident.log')
    const output = join(allowed, 'incident.sanitized.log')
    const outsideFile = join(outside, 'blocked.log')

    await writeFile(input, `Authorization: Bearer ${secretToken}\nEmail: alice@example.com\n`, 'utf8')
    await writeFile(outsideFile, `Authorization: Bearer ${outsideToken}`, 'utf8')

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
      { env: { MASKRAIL_ALLOWED_ROOTS: allowed } },
    )

    const rawSerialized = JSON.stringify(responses)
    expect(rawSerialized).not.toContain(secretToken)
    expect(rawSerialized).not.toContain(outsideToken)
    expect(rawSerialized).not.toContain('alice@example.com')

    const byId = new Map(responses.map((r) => [r.id, r]))

    const scanResult = readToolJson<{ findingCount: number; configPath: string | null }>(byId.get(1))
    expect(scanResult).toMatchObject({ findingCount: 2, configPath: null })

    const redactResult = readToolJson<{ appliedFindingCount: number; outputPath: string }>(byId.get(2))
    expect(redactResult).toMatchObject({ appliedFindingCount: 2, outputPath: output })

    const sanitized = await readFile(output, 'utf8')
    expect(sanitized).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(sanitized).not.toContain(secretToken)

    // Tool-level boundary violation returns standard MCP isError: true rather than JSON-RPC crash
    const blockedResult = readToolResult(byId.get(3))
    expect(blockedResult.isError).toBe(true)
    expect(blockedResult.content[0].text).toContain('outside MASKRAIL_ALLOWED_ROOTS')

    const packsPayload = readToolJson<{
      rulePacks: Array<{ id: string; scope: string; regions: string[] }>
    }>(byId.get(4))
    expect(packsPayload.rulePacks.length).toBe(20)
    expect(packsPayload.rulePacks.some((p) => p.id === 'pii-us' && p.scope === 'regional' && p.regions.includes('US'))).toBe(true)

    // Unknown RPC method returns JSON-RPC -32601
    expect(byId.get(5)?.error?.code).toBe(-32601)
  })

  it('supports scan_directory and redact_directory with glob, symlink skipping, and nested outputDir exclusion', async () => {
    const dir = await makeTempDir()
    const allowed = join(dir, 'allowed')
    const outside = join(dir, 'outside')
    const inputDir = join(allowed, 'logs')
    const outputDir = join(inputDir, 'nested', 'out')
    await mkdir(join(inputDir, '.git'), { recursive: true })
    await mkdir(outside)

    const token = makeSyntheticBearer('mcpdir112233')
    await writeFile(join(inputDir, 'service.log'), `Authorization: Bearer ${token}\n`, 'utf8')
    await writeFile(join(inputDir, 'ignore.txt'), `Authorization: Bearer ${token}\n`, 'utf8')
    await writeFile(join(inputDir, '.git', 'secret.log'), `Authorization: Bearer ${token}\n`, 'utf8')
    await writeFile(join(inputDir, 'bin.log'), Buffer.from([0x00, 0x01, 0x02]))
    await symlink(join(inputDir, 'service.log'), join(inputDir, 'sym.log'))

    const responses = await runMcpSession(
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'scan_directory',
            arguments: { inputDir, glob: '**/*.log', minRisk: 'high' },
          },
        },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'redact_directory',
            arguments: { inputDir, outputDir, glob: '**/*.log' },
          },
        },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'redact_directory',
            arguments: { inputDir, outputDir: join(outside, 'escape') },
          },
        },
      ],
      { env: { MASKRAIL_ALLOWED_ROOTS: allowed } },
    )

    expect(JSON.stringify(responses)).not.toContain(token)

    const byId = new Map(responses.map((r) => [r.id, r]))
    const scanOut = readToolJson<{
      scannedFiles: number
      findingCount: number
      skippedSymlinks: number
      skippedBinary: number
    }>(byId.get(1))
    expect(scanOut.scannedFiles).toBe(1)
    expect(scanOut.findingCount).toBe(1)
    expect(scanOut.skippedSymlinks).toBe(1)
    expect(scanOut.skippedBinary).toBe(1)

    const redactOut = readToolJson<{ writtenFiles: number; appliedFindingCount: number }>(byId.get(2))
    expect(redactOut.writtenFiles).toBe(1)
    expect(redactOut.appliedFindingCount).toBe(1)

    const sanitized = await readFile(join(outputDir, 'service.log'), 'utf8')
    expect(sanitized).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(sanitized).not.toContain(token)

    const escapedResult = readToolResult(byId.get(3))
    expect(escapedResult.isError).toBe(true)
    expect(escapedResult.content[0].text).toContain('outside MASKRAIL_ALLOWED_ROOTS')
  })

  it('never auto-discovers untrusted workspace configs (allowAutoDiscovery: false) and requires explicit configPath', async () => {
    const dir = await makeTempDir()
    const allowed = join(dir, 'allowed')
    const outside = join(dir, 'outside')
    await mkdir(allowed)
    await mkdir(outside)

    const token = makeSyntheticBearer('mcpcfg998877')
    const header = `Authorization: Bearer ${token}`
    const input = join(allowed, 'service.log')
    const workspaceConfig = join(allowed, 'maskrail.config.json')
    const outsideConfig = join(outside, 'maskrail.config.json')

    await writeFile(input, `${header}\n`, 'utf8')
    const cfgPayload = JSON.stringify({
      allowlist: {
        hashes: [sha256FindingValue(header)],
      },
    })
    await writeFile(workspaceConfig, cfgPayload, 'utf8')
    await writeFile(outsideConfig, cfgPayload, 'utf8')

    // Run MCP with cwd === allowed (where maskrail.config.json exists!)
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
          params: { name: 'scan_directory', arguments: { inputDir: allowed, glob: '*.log' } },
        },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: input, configPath: workspaceConfig } },
        },
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: input, configPath: outsideConfig } },
        },
      ],
      { env: { MASKRAIL_ALLOWED_ROOTS: allowed }, cwd: allowed },
    )

    expect(JSON.stringify(responses)).not.toContain(token)

    const byId = new Map(responses.map((r) => [r.id, r]))

    // Without explicit configPath, workspace maskrail.config.json MUST NOT be auto-discovered
    const autoIgnoredFile = readToolJson<{
      findingCount: number
      allowlistedCount: number
      configPath: string | null
    }>(byId.get(1))
    expect(autoIgnoredFile.findingCount).toBe(1)
    expect(autoIgnoredFile.allowlistedCount).toBe(0)
    expect(autoIgnoredFile.configPath).toBeNull()

    const autoIgnoredDir = readToolJson<{
      findingCount: number
      allowlistedCount: number
      configPath: string | null
    }>(byId.get(2))
    expect(autoIgnoredDir.findingCount).toBe(1)
    expect(autoIgnoredDir.allowlistedCount).toBe(0)
    expect(autoIgnoredDir.configPath).toBeNull()

    // Explicit configPath inside allowedRoots applies allowlist and surfaces configPath + allowlistedCount
    const explicitCfg = readToolJson<{
      findingCount: number
      allowlistedCount: number
      configPath: string | null
    }>(byId.get(3))
    expect(explicitCfg.findingCount).toBe(0)
    expect(explicitCfg.allowlistedCount).toBe(1)
    expect(explicitCfg.configPath).toContain('maskrail.config.json')

    // Explicit configPath outside allowedRoots is rejected with isError: true
    const blockedCfg = readToolResult(byId.get(4))
    expect(blockedCfg.isError).toBe(true)
    expect(blockedCfg.content[0].text).toContain('outside MASKRAIL_ALLOWED_ROOTS')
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
      { env: { MASKRAIL_ALLOWED_ROOTS: dir } },
    )

    const byId = new Map(responses.map((r) => [r.id, r]))
    const enParsed = readToolJson<{ rules: Array<{ name: string }> }>(byId.get(1))
    expect(enParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(true)
    expect(enParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(false)

    const multiParsed = readToolJson<{ rules: Array<{ name: string }> }>(byId.get(2))
    expect(multiParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(true)
    expect(multiParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(true)
  })

  it('handles JSON null and non-object frames with -32600 Invalid Request without exiting', async () => {
    const responses = await runMcpSession([
      'null',
      '[]',
      '123',
      { jsonrpc: '2.0', id: 10, method: 'tools/list' },
    ])

    expect(responses).toHaveLength(4)
    expect(responses[0]).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } })
    expect(responses[1]).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } })
    expect(responses[2]).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } })
    expect(responses[3]?.id).toBe(10)
    const listResult = responses[3]?.result as { tools?: Array<{ inputSchema?: { additionalProperties?: boolean } }> }
    expect(listResult.tools).toHaveLength(5)
    for (const tool of listResult.tools ?? []) {
      expect(tool.inputSchema?.additionalProperties).toBe(false)
    }
  })

  it('rejects unknown tool parameters, non-string array items, empty rulePackIds, and unknown pack ids', async () => {
    const dir = await makeTempDir()
    const sample = join(dir, 'sample.log')
    await writeFile(sample, `Authorization: Bearer ${makeSyntheticBearer('mcpval1234')}\n`, 'utf8')

    const responses = await runMcpSession(
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, min_risk: 'high' } },
        },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, packs: ['general'] } },
        },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'list_rule_packs', arguments: { unexpected: true } },
        },
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, rulePackIds: [123] } },
        },
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, regions: [456] } },
        },
        {
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, rulePackIds: [] } },
        },
        {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: { name: 'scan_file', arguments: { inputPath: sample, rulePackIds: ['nonexistent-pack'] } },
        },
      ],
      { env: { MASKRAIL_ALLOWED_ROOTS: dir } },
    )

    const byId = new Map(responses.map((r) => [r.id, r]))

    for (const id of [1, 2, 3]) {
      const res = readToolResult(byId.get(id))
      expect(res.isError).toBe(true)
      expect(res.content[0].text).toContain('Unknown parameter')
    }

    const badPackType = readToolResult(byId.get(4))
    expect(badPackType.isError).toBe(true)
    expect(badPackType.content[0].text).toContain('rulePackIds entries must be non-empty strings')

    const badRegionType = readToolResult(byId.get(5))
    expect(badRegionType.isError).toBe(true)
    expect(badRegionType.content[0].text).toContain('regions entries must be non-empty strings')

    const emptyPacks = readToolResult(byId.get(6))
    expect(emptyPacks.isError).toBe(true)
    expect(emptyPacks.content[0].text).toContain('non-empty array')

    const unknownPack = readToolResult(byId.get(7))
    expect(unknownPack.isError).toBe(true)
    expect(unknownPack.content[0].text).toContain('Unknown rule pack')
  })

  it('keeps Official MCP Registry server.json, package.json mcpName, glama.json, and Dockerfile aligned', async () => {
    const pkgPath = resolve(__dirname, '../package.json')
    const serverJsonPath = resolve(__dirname, '../server.json')
    const glamaJsonPath = resolve(__dirname, '../../../glama.json')
    const dockerfilePath = resolve(__dirname, '../../../Dockerfile')

    const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as {
      name: string
      mcpName?: string
      version: string
      files?: string[]
    }
    const serverJson = JSON.parse(await readFile(serverJsonPath, 'utf8')) as {
      $schema: string
      name: string
      title?: string
      description: string
      version: string
      websiteUrl?: string
      icons?: Array<{ src: string; mimeType?: string; sizes?: string[] }>
      repository?: { url: string; source: string; id?: string; subfolder?: string }
      packages?: Array<{
        registryType: string
        identifier: string
        version: string
        transport: { type: string }
        environmentVariables?: Array<{ name: string; isRequired?: boolean; isSecret?: boolean }>
      }>
    }
    const glamaJson = JSON.parse(await readFile(glamaJsonPath, 'utf8')) as {
      $schema: string
      maintainers: string[]
    }
    const dockerfile = await readFile(dockerfilePath, 'utf8')

    expect(pkg.name).toBe('@maskrail/mcp')
    expect(pkg.mcpName).toBe('io.github.seakee/maskrail')
    expect(pkg.files).toContain('server.json')

    expect(serverJson.$schema).toBe('https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json')
    expect(serverJson.name).toBe(pkg.mcpName)
    expect(serverJson.version).toBe(pkg.version)
    expect(serverJson.description.length).toBeGreaterThan(0)
    expect(serverJson.description.length).toBeLessThanOrEqual(100)
    expect(serverJson.websiteUrl).toBe('https://www.maskrail.com')
    expect(serverJson.repository).toMatchObject({
      url: 'https://github.com/seakee/MaskRail',
      source: 'github',
      subfolder: 'packages/mcp',
    })
    expect(serverJson.packages).toHaveLength(1)
    expect(serverJson.packages?.[0]).toMatchObject({
      registryType: 'npm',
      identifier: '@maskrail/mcp',
      version: pkg.version,
      transport: { type: 'stdio' },
    })
    expect(serverJson.packages?.[0].environmentVariables?.some((env) => env.name === 'MASKRAIL_ALLOWED_ROOTS')).toBe(
      true,
    )

    expect(glamaJson.$schema).toBe('https://glama.ai/mcp/schemas/server.json')
    expect(glamaJson.maintainers).toContain('seakee')

    expect(dockerfile).toContain('USER node')
    expect(dockerfile).toContain('ENTRYPOINT ["node", "src/index.js"]')
  })
})
