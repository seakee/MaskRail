import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'

const execFileAsync = promisify(execFile)
const __dirname = dirname(fileURLToPath(import.meta.url))
const CLI_ENTRY = resolve(__dirname, './index.js')

const tempDirs: string[] = []

async function makeTempDir() {
  const root = await mkdtemp(join(tmpdir(), 'maskrail-cli-test-'))
  tempDirs.push(root)
  return root
}

async function runCli(args: string[], env: NodeJS.ProcessEnv = {}) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [CLI_ENTRY, ...args], {
      env: { ...process.env, ...env },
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

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('@maskrail/cli subprocess integration', () => {
  it('supports --version, --help, and rule-packs', async () => {
    const ver = await runCli(['--version'])
    expect(ver.code).toBe(0)
    expect(ver.stdout.trim()).toBe('0.1.0')

    const help = await runCli(['--help'])
    expect(help.code).toBe(0)
    expect(help.stdout).toContain('MaskRail CLI v0.1.0')
    expect(help.stdout).toContain('maskrail redact')

    const packs = await runCli(['rule-packs'])
    expect(packs.code).toBe(0)
    const parsed = JSON.parse(packs.stdout) as { rulePacks: Array<{ id: string; ruleCount: number }> }
    expect(parsed.rulePacks.length).toBeGreaterThanOrEqual(10)
    expect(parsed.rulePacks.some((p) => p.id === 'general')).toBe(true)
  })

  it('scans and redacts a local file without printing raw secret values, and protects existing outputs', async () => {
    const dir = await makeTempDir()
    const input = join(dir, 'incident.log')
    const output = join(dir, 'incident.sanitized.log')
    const secretToken = 'mr_demo_token_998877665544'
    const secretDb = 'postgres://app:DemoPass99@10.24.8.15:5432/orders'

    await writeFile(
      input,
      [
        `Authorization: Bearer ${secretToken}`,
        `DATABASE_URL=${secretDb}`,
        '2026-12-08 ERROR Request from 203.0.113.42 (alice@example.com) at /Users/alice/app/server.ts:48',
      ].join('\n'),
      'utf8',
    )

    const scan = await runCli(['scan', '--in', input])
    expect(scan.code).toBe(0)
    expect(scan.stdout).not.toContain(secretToken)
    expect(scan.stdout).not.toContain('DemoPass99')
    expect(scan.stdout).not.toContain('alice@example.com')
    const scanJson = JSON.parse(scan.stdout) as { findingCount: number; risks: { high: number } }
    expect(scanJson.findingCount).toBe(5)
    expect(scanJson.risks.high).toBe(2)

    const redact = await runCli(['redact', '--in', input, '--out', output])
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
    const refuseExisting = await runCli(['redact', '--in', input, '--out', output])
    expect(refuseExisting.code).toBe(1)
    expect(refuseExisting.stderr).toContain('Output path already exists')

    // Refuses to overwrite the source file even with --overwrite
    const refuseSource = await runCli(['redact', '--in', input, '--out', input, '--overwrite'])
    expect(refuseSource.code).toBe(1)
    expect(refuseSource.stderr).toContain('Refusing to overwrite the input file')

    // Allows intentional overwrite when --overwrite is supplied
    const allowOverwrite = await runCli(['redact', '--in', input, '--out', output, '--overwrite'])
    expect(allowOverwrite.code).toBe(0)
  })

  it('enforces --roots directory boundaries', async () => {
    const dir = await makeTempDir()
    const allowed = join(dir, 'allowed')
    const outside = join(dir, 'outside')
    await mkdir(allowed)
    await mkdir(outside)
    const outsideFile = join(outside, 'secret.log')
    await writeFile(outsideFile, 'Authorization: Bearer mr_demo_token_998877665544', 'utf8')

    const res = await runCli(['scan', '--in', outsideFile, '--roots', allowed])
    expect(res.code).toBe(1)
    expect(res.stderr).toContain('outside MASKRAIL_ALLOWED_ROOTS')
  })
})
