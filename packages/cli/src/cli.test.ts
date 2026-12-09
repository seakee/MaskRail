import { execFile, spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { sha256FindingValue } from '../../local-files/src/index.js'

const execFileAsync = promisify(execFile)
const __dirname = dirname(fileURLToPath(import.meta.url))
const CLI_ENTRY = resolve(__dirname, './index.js')

const tempDirs: string[] = []

function makeSyntheticBearer(suffix = '998877665544') {
  return ['mr', 'demo', 'token', suffix].join('_')
}

async function makeTempDir() {
  const root = await mkdtemp(join(tmpdir(), 'maskrail-cli-test-'))
  tempDirs.push(root)
  return root
}

async function runCli(
  args: string[],
  options: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [CLI_ENTRY, ...args], {
      env: { ...process.env, ...options.env },
      cwd: options.cwd,
      encoding: 'utf8',
    })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const err = error as { code?: number; stdout?: string; stderr?: string }
    return {
      code: typeof err.code === 'number' ? err.code : 1,
      stdout: err.stdout ?? '',
      stderr: err.stderr ?? '',
    }
  }
}

function runCliWithStdin(
  args: string[],
  stdinData: string | Buffer,
  options: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [CLI_ENTRY, ...args], {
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
    child.stdin.on('error', () => {
      // Ignore EPIPE when child fails closed early on overflow/binary input
    })
    child.on('error', rejectPromise)
    child.on('close', (code) => {
      resolvePromise({ code: code ?? 1, stdout, stderr })
    })

    child.stdin.end(stdinData)
  })
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('@maskrail/cli subprocess integration', () => {
  it('supports --version, --help, and rule-packs', async () => {
    const ver = await runCli(['--version'])
    expect(ver.code).toBe(0)
    expect(ver.stdout.trim()).toBe('0.5.1')

    const help = await runCli(['--help'])
    expect(help.code).toBe(0)
    expect(help.stdout).toContain('MaskRail CLI v0.5.1')
    expect(help.stdout).toContain('--stdin')
    expect(help.stdout).toContain('--fail-on-findings')
    expect(help.stdout).toContain('--dir')
    expect(help.stdout).toContain('--config')
    expect(help.stdout).toContain('--locale')
    expect(help.stdout).toContain('--region')

    const packs = await runCli(['rule-packs'])
    expect(packs.code).toBe(0)
    const parsed = JSON.parse(packs.stdout) as {
      rulePacks: Array<{ id: string; ruleCount: number; scope: string; regions: string[] }>
    }
    expect(parsed.rulePacks.length).toBe(20)
    expect(parsed.rulePacks.some((p) => p.id === 'general' && p.scope === 'global')).toBe(true)
    expect(parsed.rulePacks.some((p) => p.id === 'china' && p.scope === 'regional' && p.regions.includes('CN'))).toBe(true)
  })

  it('scans and redacts a local file without printing raw secret values, and protects existing outputs', async () => {
    const dir = await makeTempDir()
    const input = join(dir, 'incident.log')
    const output = join(dir, 'incident.sanitized.log')
    const secretToken = makeSyntheticBearer()
    const secretDb = ['postgres://app', ':', 'DemoPass99', '@10.24.8.15:5432/orders'].join('')

    await writeFile(
      input,
      [
        `Authorization: Bearer ${secretToken}`,
        `DATABASE_URL=${secretDb}`,
        '2026-12-08 ERROR Request from 203.0.113.42 (alice@example.com) at /Users/alice/app/server.ts:48',
      ].join('\n'),
      'utf8',
    )

    const scan = await runCli(['scan', '--in', input, '--no-config'])
    expect(scan.code).toBe(0)
    expect(scan.stdout).not.toContain(secretToken)
    expect(scan.stdout).not.toContain('DemoPass99')
    expect(scan.stdout).not.toContain('alice@example.com')
    const scanJson = JSON.parse(scan.stdout) as {
      findingCount: number
      risks: { high: number }
      configPath: string | null
      allowlistedCount: number
    }
    expect(scanJson.findingCount).toBe(5)
    expect(scanJson.risks.high).toBe(2)
    expect(scanJson.configPath).toBeNull()
    expect(scanJson.allowlistedCount).toBe(0)

    const redact = await runCli(['redact', '--in', input, '--out', output, '--no-config'])
    expect(redact.code).toBe(0)
    expect(redact.stdout).not.toContain(secretToken)
    expect(redact.stdout).not.toContain('DemoPass99')
    const redactJson = JSON.parse(redact.stdout) as { appliedFindingCount: number; outputPath: string }
    expect(redactJson.appliedFindingCount).toBe(5)
    expect(redactJson.outputPath).toBe(output)

    const sanitized = await readFile(output, 'utf8')
    expect(sanitized).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(sanitized).toContain('[REDACTED_DATABASE_URL_1]')
    expect(sanitized).not.toContain(secretToken)
    expect(sanitized).not.toContain('DemoPass99')

    // Refuses to overwrite an existing output without --overwrite
    const refuseExisting = await runCli(['redact', '--in', input, '--out', output, '--no-config'])
    expect(refuseExisting.code).toBe(1)
    expect(refuseExisting.stderr).toContain('Output path already exists')

    // Refuses to overwrite the source file even with --overwrite
    const refuseSource = await runCli(['redact', '--in', input, '--out', input, '--overwrite', '--no-config'])
    expect(refuseSource.code).toBe(1)
    expect(refuseSource.stderr).toContain('Refusing to overwrite the input file')

    // Allows intentional overwrite when --overwrite is supplied
    const allowOverwrite = await runCli(['redact', '--in', input, '--out', output, '--overwrite', '--no-config'])
    expect(allowOverwrite.code).toBe(0)
  })

  it('supports --stdin scan and redact with stdout isolation, --stats-stderr, and fail-closed overflow/binary guards', async () => {
    const token = makeSyntheticBearer('stdin11223344')
    const input = `Authorization: Bearer ${token}\nContact: alice@example.com\n`

    // redact --stdin writes ONLY raw redacted text to stdout
    const redactRes = await runCliWithStdin(['redact', '--stdin', '--no-config'], input)
    expect(redactRes.code).toBe(0)
    expect(redactRes.stderr).toBe('')
    expect(redactRes.stdout).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(redactRes.stdout).not.toContain(token)
    expect(redactRes.stdout).not.toContain('alice@example.com')

    // redact --stdin --stats-stderr writes JSON summary to stderr without raw secret values
    const redactStats = await runCliWithStdin(['redact', '--stdin', '--stats-stderr', '--no-config'], input)
    expect(redactStats.code).toBe(0)
    expect(redactStats.stdout).not.toContain(token)
    expect(redactStats.stderr).not.toContain(token)
    expect(redactStats.stderr).not.toContain('alice@example.com')
    const stderrSummary = JSON.parse(redactStats.stderr) as { appliedFindingCount: number; findingCount: number }
    expect(stderrSummary.appliedFindingCount).toBe(2)
    expect(stderrSummary.findingCount).toBe(2)

    // Overflow fails closed BEFORE writing anything to stdout and leaks zero secret snippets to stderr
    const overflowRes = await runCliWithStdin(['redact', '--stdin', '--max-bytes', '32', '--no-config'], input)
    expect(overflowRes.code).toBe(1)
    expect(overflowRes.stdout).toBe('')
    expect(overflowRes.stderr).toContain('exceeds maximum allowed size')
    expect(overflowRes.stderr).not.toContain(token)

    // Binary input fails closed with zero stdout
    const binaryRes = await runCliWithStdin(
      ['redact', '--stdin', '--no-config'],
      Buffer.concat([Buffer.from(`Authorization: Bearer ${token}`), Buffer.from([0x00, 0x01])]),
    )
    expect(binaryRes.code).toBe(1)
    expect(binaryRes.stdout).toBe('')
    expect(binaryRes.stderr).toContain('Binary content detected')
    expect(binaryRes.stderr).not.toContain(token)

    // Invalid UTF-8 fails closed with zero stdout
    const badUtf8Res = await runCliWithStdin(
      ['redact', '--stdin', '--no-config'],
      Buffer.from([0x61, 0x62, 0xff, 0xfe]),
    )
    expect(badUtf8Res.code).toBe(1)
    expect(badUtf8Res.stdout).toBe('')
    expect(badUtf8Res.stderr).toContain('not valid UTF-8')
  })

  it('implements --fail-on-findings exit codes (0 clean, 2 findings >= minRisk, 1 error)', async () => {
    const token = makeSyntheticBearer('gate11223344')

    // Clean input -> 0
    const clean = await runCliWithStdin(['scan', '--stdin', '--fail-on-findings', '--no-config'], 'status=ok\n')
    expect(clean.code).toBe(0)
    expect(JSON.parse(clean.stdout).findingCount).toBe(0)

    // Only low-risk finding (IPv4) with --min-risk high -> 0
    const lowOnly = await runCliWithStdin(
      ['scan', '--stdin', '--fail-on-findings', '--min-risk', 'high', '--no-config'],
      'client_ip=203.0.113.42\n',
    )
    expect(lowOnly.code).toBe(0)
    expect(JSON.parse(lowOnly.stdout).findingCount).toBe(0)

    // High-risk finding with --fail-on-findings --min-risk high -> 2
    const highHit = await runCliWithStdin(
      ['scan', '--stdin', '--fail-on-findings', '--min-risk', 'high', '--no-config'],
      `Authorization: Bearer ${token}\n`,
    )
    expect(highHit.code).toBe(2)
    expect(highHit.stdout).not.toContain(token)
    expect(JSON.parse(highHit.stdout).findingCount).toBe(1)

    // Invalid min-risk -> 1
    const badRisk = await runCliWithStdin(
      ['scan', '--stdin', '--fail-on-findings', '--min-risk', 'critical', '--no-config'],
      'status=ok\n',
    )
    expect(badRisk.code).toBe(1)
  })

  it('supports --dir and --out-dir batch processing with --glob, symlink skip, and nested out-dir exclusion', async () => {
    const dir = await makeTempDir()
    const inputDir = join(dir, 'logs')
    const outDir = join(inputDir, 'nested', 'sanitized')
    await mkdir(join(inputDir, '.git'), { recursive: true })
    await mkdir(join(inputDir, 'node_modules'), { recursive: true })

    const token = makeSyntheticBearer('batch11223344')
    await writeFile(join(inputDir, 'api.log'), `Authorization: Bearer ${token}\n`, 'utf8')
    await writeFile(join(inputDir, 'readme.txt'), `Authorization: Bearer ${token}\n`, 'utf8')
    await writeFile(join(inputDir, '.git', 'leak.log'), `Authorization: Bearer ${token}\n`, 'utf8')
    await writeFile(join(inputDir, 'node_modules', 'dep.log'), `Authorization: Bearer ${token}\n`, 'utf8')
    await symlink(join(inputDir, 'api.log'), join(inputDir, 'link.log'))

    const scanDir = await runCli([
      'scan',
      '--dir',
      inputDir,
      '--glob',
      '**/*.log',
      '--fail-on-findings',
      '--roots',
      dir,
      '--no-config',
    ])
    expect(scanDir.code).toBe(2)
    expect(scanDir.stdout).not.toContain(token)
    const scanParsed = JSON.parse(scanDir.stdout) as {
      scannedFiles: number
      findingCount: number
      skippedSymlinks: number
    }
    expect(scanParsed.scannedFiles).toBe(1)
    expect(scanParsed.findingCount).toBe(1)
    expect(scanParsed.skippedSymlinks).toBe(1)

    const redactDir = await runCli([
      'redact',
      '--dir',
      inputDir,
      '--out-dir',
      outDir,
      '--glob',
      '**/*.log',
      '--roots',
      dir,
      '--no-config',
    ])
    expect(redactDir.code).toBe(0)
    expect(redactDir.stdout).not.toContain(token)
    const redactParsed = JSON.parse(redactDir.stdout) as { writtenFiles: number; appliedFindingCount: number }
    expect(redactParsed.writtenFiles).toBe(1)
    expect(redactParsed.appliedFindingCount).toBe(1)

    const sanitizedContent = await readFile(join(outDir, 'api.log'), 'utf8')
    expect(sanitizedContent).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(sanitizedContent).not.toContain(token)

    // Forbids --dir === --out-dir
    const sameDir = await runCli(['redact', '--dir', inputDir, '--out-dir', inputDir, '--no-config'])
    expect(sameDir.code).toBe(1)
    expect(sameDir.stderr).toContain('same directory')
  })

  it('supports --config, auto-discovery in cwd, --no-config, and rejects .js configs', async () => {
    const dir = await makeTempDir()
    const token = makeSyntheticBearer('cfg11223344')
    const header = `Authorization: Bearer ${token}`
    const input = join(dir, 'app.log')
    await writeFile(input, `${header}\n`, 'utf8')

    await writeFile(
      join(dir, 'maskrail.config.json'),
      JSON.stringify({
        allowlist: {
          hashes: [sha256FindingValue(header)],
        },
      }),
      'utf8',
    )

    // Auto-discovers maskrail.config.json in cwd
    const autoScan = await runCli(['scan', '--in', input, '--fail-on-findings'], { cwd: dir })
    expect(autoScan.code).toBe(0)
    const autoJson = JSON.parse(autoScan.stdout) as {
      findingCount: number
      allowlistedCount: number
      configPath: string | null
    }
    expect(autoJson.findingCount).toBe(0)
    expect(autoJson.allowlistedCount).toBe(1)
    expect(autoJson.configPath).toContain('maskrail.config.json')

    // --no-config disables auto-discovery
    const noCfgScan = await runCli(['scan', '--in', input, '--no-config', '--fail-on-findings'], { cwd: dir })
    expect(noCfgScan.code).toBe(2)
    const noCfgJson = JSON.parse(noCfgScan.stdout) as { findingCount: number; configPath: string | null }
    expect(noCfgJson.findingCount).toBe(1)
    expect(noCfgJson.configPath).toBeNull()

    // Rejects .js config file
    const jsCfg = join(dir, 'maskrail.config.js')
    await writeFile(jsCfg, 'export default {}', 'utf8')
    const badCfg = await runCli(['scan', '--in', input, '--config', jsCfg])
    expect(badCfg.code).toBe(1)
    expect(badCfg.stderr).toContain('.json')
  })

  it('enforces --roots directory boundaries', async () => {
    const dir = await makeTempDir()
    const allowed = join(dir, 'allowed')
    const outside = join(dir, 'outside')
    await mkdir(allowed)
    await mkdir(outside)
    const outsideFile = join(outside, 'secret.log')
    await writeFile(outsideFile, `Authorization: Bearer ${makeSyntheticBearer()}`, 'utf8')

    const res = await runCli(['scan', '--in', outsideFile, '--roots', allowed, '--no-config'])
    expect(res.code).toBe(1)
    expect(res.stderr).toContain('outside MASKRAIL_ALLOWED_ROOTS')
  })

  it('supports --locale and --region overrides for regional PII packs', async () => {
    const dir = await makeTempDir()
    const sample = join(dir, 'regional.log')
    await writeFile(sample, 'order_ref=13800138000\nssn=123-45-6789\n', 'utf8')

    const enScan = await runCli(['scan', '--in', sample, '--locale', 'en', '--no-config'])
    expect(enScan.code).toBe(0)
    const enParsed = JSON.parse(enScan.stdout) as { rules: Array<{ name: string; count: number }> }
    expect(enParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(true)
    expect(enParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(false)

    const zhScan = await runCli(['scan', '--in', sample, '--locale', 'zh-CN', '--no-config'])
    expect(zhScan.code).toBe(0)
    const zhParsed = JSON.parse(zhScan.stdout) as { rules: Array<{ name: string; count: number }> }
    expect(zhParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(true)
    expect(zhParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(false)

    const multiRegion = await runCli(['scan', '--in', sample, '--region', 'CN,US', '--no-config'])
    expect(multiRegion.code).toBe(0)
    const multiParsed = JSON.parse(multiRegion.stdout) as { rules: Array<{ name: string; count: number }> }
    expect(multiParsed.rules.some((r) => r.name === 'China Mobile Phone')).toBe(true)
    expect(multiParsed.rules.some((r) => r.name === 'US Social Security Number')).toBe(true)
  })

  it('fails closed on missing option values, mutually exclusive source flags, and invalid options', async () => {
    const dir = await makeTempDir()
    const input = join(dir, 'raw.log')
    const output = join(dir, 'out.log')
    await writeFile(input, `Authorization: Bearer ${makeSyntheticBearer('opt123456')}\n`, 'utf8')

    const badPacks = await runCli(['redact', '--in', input, '--out', output, '--packs', '--overwrite'])
    expect(badPacks.code).toBe(1)
    expect(badPacks.stderr).toContain('Missing value for --packs')

    const badRegion = await runCli(['scan', '--in', input, '--region'])
    expect(badRegion.code).toBe(1)
    expect(badRegion.stderr).toContain('Missing value for --region')

    const noSource = await runCli(['scan'])
    expect(noSource.code).toBe(1)
    expect(noSource.stderr).toContain('Missing input source')

    const dualSource = await runCli(['scan', '--in', input, '--stdin'])
    expect(dualSource.code).toBe(1)
    expect(dualSource.stderr).toContain('mutually exclusive')

    const dualConfig = await runCli(['scan', '--in', input, '--config', join(dir, 'a.json'), '--no-config'])
    expect(dualConfig.code).toBe(1)
    expect(dualConfig.stderr).toContain('mutually exclusive')

    const badMaxBytes = await runCli(['scan', '--in', input, '--max-bytes', '0'])
    expect(badMaxBytes.code).toBe(1)
    expect(badMaxBytes.stderr).toContain('--max-bytes')
  })

  it('fails closed on empty/unknown --packs and supports brace glob **/*.{log,env}', async () => {
    const dir = await makeTempDir()
    const inputDir = join(dir, 'logs')
    const outDir = join(dir, 'sanitized')
    await mkdir(inputDir, { recursive: true })

    const tokenLog = makeSyntheticBearer('globlog112233')
    const tokenEnv = makeSyntheticBearer('globenv445566')
    await writeFile(join(inputDir, 'app.log'), `Authorization: Bearer ${tokenLog}\n`, 'utf8')
    await writeFile(join(inputDir, '.env'), `Authorization: Bearer ${tokenEnv}\n`, 'utf8')
    await writeFile(join(inputDir, 'readme.txt'), `Authorization: Bearer ${tokenLog}\n`, 'utf8')

    // Empty comma-only --packs fails closed with exit code 1
    const commaPacks = await runCli(['scan', '--in', join(inputDir, 'app.log'), '--packs', ',', '--no-config'])
    expect(commaPacks.code).toBe(1)
    expect(commaPacks.stderr).toContain('--packs')

    // Unknown pack ID fails closed with exit code 1
    const unknownPack = await runCli([
      'scan',
      '--in',
      join(inputDir, 'app.log'),
      '--packs',
      'nonexistent-pack',
      '--no-config',
    ])
    expect(unknownPack.code).toBe(1)
    expect(unknownPack.stderr).toContain('Unknown rule pack')

    // Brace glob **/*.{log,env} matches both .log and .env while excluding .txt
    const scanBrace = await runCli([
      'scan',
      '--dir',
      inputDir,
      '--glob',
      '**/*.{log,env}',
      '--roots',
      dir,
      '--no-config',
    ])
    expect(scanBrace.code).toBe(0)
    const scanJson = JSON.parse(scanBrace.stdout) as {
      scannedFiles: number
      findingCount: number
      files: Array<{ path: string }>
    }
    expect(scanJson.scannedFiles).toBe(2)
    expect(scanJson.findingCount).toBe(2)
    expect(scanJson.files.map((f) => f.path)).toEqual(['.env', 'app.log'])

    const redactBrace = await runCli([
      'redact',
      '--dir',
      inputDir,
      '--out-dir',
      outDir,
      '--glob',
      '**/*.{log,env}',
      '--roots',
      dir,
      '--no-config',
    ])
    expect(redactBrace.code).toBe(0)
    expect(await readFile(join(outDir, 'app.log'), 'utf8')).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(await readFile(join(outDir, '.env'), 'utf8')).toContain('[REDACTED_AUTHORIZATION_1]')
  })

  it('fails closed when --roots is explicitly passed as empty or whitespace', async () => {
    const dir = await makeTempDir()
    const inputPath = join(dir, 'app.log')
    await writeFile(inputPath, 'status=ok\n', 'utf8')

    const emptyRoots = await runCli(['scan', '--in', inputPath, '--roots', '', '--no-config'])
    expect(emptyRoots.code).toBe(1)
    expect(emptyRoots.stderr).toContain('--roots')

    const blankRoots = await runCli(['scan', '--in', inputPath, '--roots', '   ', '--no-config'])
    expect(blankRoots.code).toBe(1)
    expect(blankRoots.stderr).toContain('--roots')
  })
})
