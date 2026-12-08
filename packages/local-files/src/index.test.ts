import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { isWithinRoot } from './config.js'
import * as localFilesExports from './index.js'
import {
  BINARY_PROBE_BYTES,
  DEFAULT_MAX_TEXT_BYTES,
  HARD_MAX_TEXT_BYTES,
  compileGlob,
  decodeUtf8TextBuffer,
  getAllowedRootsFromEnv,
  listRulePacks,
  loadMaskRailConfig,
  normalizeMaxTextBytes,
  redactLocalDirectory,
  redactLocalTextFile,
  redactTextContent,
  scanLocalDirectory,
  scanLocalTextFile,
  scanTextContent,
  sha256FindingValue,
  validateCustomRulePattern,
} from './index.js'

const execFileAsync = promisify(execFile)
const __dirname = dirname(fileURLToPath(import.meta.url))
const tempDirs: string[] = []

function makeSyntheticBearer(suffix = '998877665544') {
  return ['mr', 'demo', 'token', suffix].join('_')
}

function makeSyntheticJwt() {
  return ['abcdefghijklmnop', 'qrstuvwxyz', '1234567890'].join('.')
}

async function makeTempTree() {
  const root = await mkdtemp(join(tmpdir(), 'maskrail-local-files-'))
  tempDirs.push(root)
  const allowed = join(root, 'allowed')
  const outside = join(root, 'outside')
  await mkdir(allowed)
  await mkdir(outside)
  return { root, allowed, outside }
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('decodeUtf8TextBuffer & size/binary/UTF-8 invariants', () => {
  it('exposes size and binary probe constants and clamps maxBytes to [1, HARD_MAX_TEXT_BYTES]', () => {
    expect(DEFAULT_MAX_TEXT_BYTES).toBe(10 * 1024 * 1024)
    expect(HARD_MAX_TEXT_BYTES).toBe(50 * 1024 * 1024)
    expect(BINARY_PROBE_BYTES).toBe(8192)
    expect(normalizeMaxTextBytes(undefined)).toBe(DEFAULT_MAX_TEXT_BYTES)
    expect(normalizeMaxTextBytes(0)).toBe(1)
    expect(normalizeMaxTextBytes(-10)).toBe(1)
    expect(normalizeMaxTextBytes(HARD_MAX_TEXT_BYTES * 4)).toBe(HARD_MAX_TEXT_BYTES)
  })

  it('rejects oversized, binary (NUL), and invalid UTF-8 buffers with stable error codes', () => {
    expect(decodeUtf8TextBuffer(Buffer.from('hello 世界\n', 'utf8'))).toBe('hello 世界\n')

    expect(() => decodeUtf8TextBuffer(Buffer.from('abcdef', 'utf8'), { maxBytes: 4 })).toThrowError(
      expect.objectContaining({ code: 'FILE_TOO_LARGE' }),
    )

    const binaryBuf = Buffer.from([0x61, 0x62, 0x00, 0x63])
    expect(() => decodeUtf8TextBuffer(binaryBuf)).toThrowError(expect.objectContaining({ code: 'BINARY_FILE' }))

    const invalidUtf8 = Buffer.from([0x66, 0x6f, 0x6f, 0xff, 0xfe])
    expect(() => decodeUtf8TextBuffer(invalidUtf8)).toThrowError(expect.objectContaining({ code: 'INVALID_UTF8' }))
  })
})

describe('local file allowed roots, single-read, multi-level dirs, and atomic writes', () => {
  it('rejects input symlinks that resolve outside allowed roots', async () => {
    const { allowed, outside } = await makeTempTree()
    const outsideFile = join(outside, 'secret.log')
    const link = join(allowed, 'linked-secret.log')
    await writeFile(outsideFile, `Authorization: Bearer ${makeSyntheticJwt()}`)
    await symlink(outsideFile, link)

    await expect(scanLocalTextFile({ inputPath: link, allowedRoots: [allowed] })).rejects.toThrow(
      'inputPath is outside MASKRAIL_ALLOWED_ROOTS',
    )
  })

  it('rejects output symlinks that resolve outside allowed roots', async () => {
    const { allowed, outside } = await makeTempTree()
    const input = join(allowed, 'input.log')
    const outsideOutput = join(outside, 'sanitized.log')
    const outputLink = join(allowed, 'linked-output.log')
    await writeFile(input, `Authorization: Bearer ${makeSyntheticJwt()}`)
    await writeFile(outsideOutput, '')
    await symlink(outsideOutput, outputLink)

    await expect(
      redactLocalTextFile({
        inputPath: input,
        outputPath: outputLink,
        allowedRoots: [allowed],
        overwrite: true,
      }),
    ).rejects.toThrow('outputPath is outside MASKRAIL_ALLOWED_ROOTS')
  })

  it('rejects output symlinks that resolve to the input file', async () => {
    const { allowed } = await makeTempTree()
    const input = join(allowed, 'input.log')
    const outputLink = join(allowed, 'linked-input.log')
    await writeFile(input, `Authorization: Bearer ${makeSyntheticJwt()}`)
    await symlink(input, outputLink)

    await expect(
      redactLocalTextFile({
        inputPath: input,
        outputPath: outputLink,
        allowedRoots: [allowed],
        overwrite: true,
      }),
    ).rejects.toThrow('Refusing to overwrite the input file')
  })

  it('validates multi-level new output directories before mkdir and writes atomically with mode 0o600', async () => {
    const { allowed, outside } = await makeTempTree()
    const token = makeSyntheticBearer()
    const input = join(allowed, 'input.log')
    await writeFile(input, `Authorization: Bearer ${token}\n`, 'utf8')

    // Multi-level new directory inside allowedRoots succeeds
    const nestedOutput = join(allowed, 'level1', 'level2', 'sanitized.log')
    const res = await redactLocalTextFile({
      inputPath: input,
      outputPath: nestedOutput,
      allowedRoots: [allowed],
    })
    expect(res.appliedFindingCount).toBe(1)
    expect(res.outputPath).toBe(nestedOutput)
    expect(res.configPath).toBeNull()
    expect(res.allowlistedCount).toBe(0)

    const outputText = await readFile(nestedOutput, 'utf8')
    expect(outputText).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(outputText).not.toContain(token)

    // No leftover temp files in destination directory
    const dirEntries = await readdir(join(allowed, 'level1', 'level2'))
    expect(dirEntries).toEqual(['sanitized.log'])

    if (process.platform !== 'win32') {
      const info = await stat(nestedOutput)
      expect(info.mode & 0o777).toBe(0o600)
    }

    // Multi-level new directory outside allowedRoots is rejected BEFORE mkdir
    const escapedNested = join(outside, 'should-not-exist', 'nested', 'out.log')
    await expect(
      redactLocalTextFile({
        inputPath: input,
        outputPath: escapedNested,
        allowedRoots: [allowed],
      }),
    ).rejects.toThrow('outputPath is outside MASKRAIL_ALLOWED_ROOTS')
    await expect(stat(join(outside, 'should-not-exist'))).rejects.toThrow()

    // Symlinked prefix inside allowedRoots pointing to another dir inside allowedRoots is rejected
    const realSub = join(allowed, 'real-sub')
    const linkSub = join(allowed, 'link-sub')
    await mkdir(realSub)
    await symlink(realSub, linkSub)
    await expect(
      redactLocalTextFile({
        inputPath: input,
        outputPath: join(linkSub, 'deeper', 'out.log'),
        allowedRoots: [allowed],
      }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'SYMLINK_NOT_ALLOWED' }))
    await expect(stat(join(realSub, 'deeper'))).rejects.toThrow()
  })

  it('rejects binary, invalid UTF-8, and oversized files in single-file scan and redact', async () => {
    const { allowed } = await makeTempTree()
    const binFile = join(allowed, 'data.bin')
    const badUtf8File = join(allowed, 'bad.txt')
    const bigFile = join(allowed, 'big.log')
    await writeFile(binFile, Buffer.from([0x41, 0x00, 0x42]))
    await writeFile(badUtf8File, Buffer.from([0x41, 0xff, 0xfe]))
    await writeFile(bigFile, 'x'.repeat(200), 'utf8')

    await expect(scanLocalTextFile({ inputPath: binFile, allowedRoots: [allowed] })).rejects.toThrowError(
      expect.objectContaining({ code: 'BINARY_FILE' }),
    )
    await expect(scanLocalTextFile({ inputPath: badUtf8File, allowedRoots: [allowed] })).rejects.toThrowError(
      expect.objectContaining({ code: 'INVALID_UTF8' }),
    )
    await expect(
      redactLocalTextFile({
        inputPath: bigFile,
        outputPath: join(allowed, 'big.out.log'),
        maxBytes: 100,
        allowedRoots: [allowed],
      }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'FILE_TOO_LARGE' }))
  })

  it('applies locale and region defaults for regional PII packs while respecting explicit rulePackIds', async () => {
    const { allowed } = await makeTempTree()
    const sample = join(allowed, 'regional.log')
    await writeFile(sample, 'order_ref=13800138000\nssn=123-45-6789\n', 'utf8')

    const enScan = await scanLocalTextFile({ inputPath: sample, locale: 'en', allowedRoots: [allowed] })
    expect(enScan.findings.some((f) => f.ruleId === 'us-ssn')).toBe(true)
    expect(enScan.findings.some((f) => f.ruleId === 'china-mobile-phone')).toBe(false)

    const zhScan = await scanLocalTextFile({ inputPath: sample, locale: 'zh-CN', allowedRoots: [allowed] })
    expect(zhScan.findings.some((f) => f.ruleId === 'china-mobile-phone')).toBe(true)
    expect(zhScan.findings.some((f) => f.ruleId === 'us-ssn')).toBe(false)

    const multiRegion = await scanLocalTextFile({ inputPath: sample, regions: ['CN', 'US'], allowedRoots: [allowed] })
    expect(multiRegion.findings.some((f) => f.ruleId === 'china-mobile-phone')).toBe(true)
    expect(multiRegion.findings.some((f) => f.ruleId === 'us-ssn')).toBe(true)

    const { rulePacks } = await listRulePacks()
    expect(rulePacks.length).toBe(20)
    const chinaPack = rulePacks.find((p) => p.id === 'china')
    expect(chinaPack).toMatchObject({ scope: 'regional', regions: ['CN'] })
  })
})

describe('declarative JSON config, allowlist hashes, and custom rule ReDoS guard', () => {
  it('rejects executable config formats (.js/.mjs/.cjs/.ts) and unknown schema keys', async () => {
    const { allowed } = await makeTempTree()
    for (const ext of ['.js', '.mjs', '.cjs', '.ts']) {
      const cfgPath = join(allowed, `maskrail.config${ext}`)
      await writeFile(cfgPath, 'export default {}', 'utf8')
      await expect(loadMaskRailConfig({ configPath: cfgPath, allowedRoots: [allowed] })).rejects.toThrowError(
        expect.objectContaining({ code: 'INVALID_CONFIG_FORMAT' }),
      )
    }

    const badSchemaPath = join(allowed, 'bad-schema.json')
    await writeFile(badSchemaPath, JSON.stringify({ unknownField: true }), 'utf8')
    await expect(loadMaskRailConfig({ configPath: badSchemaPath, allowedRoots: [allowed] })).rejects.toThrowError(
      expect.objectContaining({ code: 'INVALID_CONFIG_SCHEMA' }),
    )

    const badLiteralPath = join(allowed, 'bad-literal.json')
    await writeFile(badLiteralPath, JSON.stringify({ allowlist: { literals: ['   '] } }), 'utf8')
    await expect(loadMaskRailConfig({ configPath: badLiteralPath, allowedRoots: [allowed] })).rejects.toThrowError(
      expect.objectContaining({ code: 'INVALID_CONFIG_SCHEMA' }),
    )

    const badHashPath = join(allowed, 'bad-hash.json')
    await writeFile(badHashPath, JSON.stringify({ allowlist: { hashes: ['md5:1234'] } }), 'utf8')
    await expect(loadMaskRailConfig({ configPath: badHashPath, allowedRoots: [allowed] })).rejects.toThrowError(
      expect.objectContaining({ code: 'INVALID_CONFIG_SCHEMA' }),
    )
  })

  it('rejects ReDoS nested quantifiers, adjacent quantifiers, backreferences, unbounded lookbehinds, blanket wildcards, and disallowed flags', () => {
    const rejectedPatterns = [
      '(a+)+',
      '(\\w+)*',
      '(a|aa)+',
      '((?:[a-z]+)_)+',
      'a++',
      'a*+',
      'a+*',
      '(foo)\\1',
      '(?<tok>abc)\\k<tok>',
      '(?<=a+)secret',
      '(?<!\\w*)secret',
      '.*',
      '.+',
      '^.*$',
      '[\\s\\S]*',
      '[\\s\\S]+',
      'A'.repeat(257),
    ]

    for (const pattern of rejectedPatterns) {
      expect(() => validateCustomRulePattern(pattern), `expected reject for ${pattern}`).toThrowError(
        expect.objectContaining({ code: 'INVALID_CUSTOM_RULE' }),
      )
    }

    expect(() => validateCustomRulePattern('ACME_[A-Z0-9]{8}', 'g')).toThrowError(
      expect.objectContaining({ code: 'INVALID_CUSTOM_RULE' }),
    )
    expect(() => validateCustomRulePattern('ACME_[A-Z0-9]{8}', 's')).toThrowError(
      expect.objectContaining({ code: 'INVALID_CUSTOM_RULE' }),
    )

    // Safe patterns succeed
    expect(validateCustomRulePattern('ACME_KEY_[A-Z0-9]{12}', 'i').regex.flags).toBe('gi')
    expect(validateCustomRulePattern('(?:[A-Z0-9]{4}-){3}[A-Z0-9]{4}').regex.flags).toBe('g')
    expect(validateCustomRulePattern('(?<=token=)[A-Za-z0-9]{12}').regex.flags).toBe('g')
  })

  it('applies sha256 allowlist hashes, disabledRuleIds, customRules, and surfaces config metadata', async () => {
    const { allowed } = await makeTempTree()
    const allowedToken = makeSyntheticBearer('allow00112233')
    const keptToken = makeSyntheticBearer('keep99887766')
    const customToken = ['ACME', 'KEY', '1234567890ABCDEF'].join('_')

    const headerValue = `Authorization: Bearer ${allowedToken}`
    const configFile = join(allowed, 'maskrail.config.json')
    await writeFile(
      configFile,
      JSON.stringify({
        disabledPackIds: ['nginx'],
        disabledRuleIds: ['file-path'],
        allowlist: {
          hashes: [sha256FindingValue(headerValue)],
          literals: ['alice@example.com'],
        },
        customRules: [
          {
            id: 'acme-custom-token',
            name: 'ACME Custom Token',
            pattern: 'ACME_KEY_[A-Z0-9]{16}',
            flags: 'i',
            risk: 'high',
            placeholder: 'ACME_TOKEN',
          },
        ],
      }),
      'utf8',
    )

    const sample = [
      headerValue,
      `Authorization: Bearer ${keptToken}`,
      `custom=${customToken}`,
      'contact=alice@example.com',
      'path=/Users/alice/app/server.ts',
    ].join('\n')

    // Auto-discovery disabled by default: config is not applied
    const noAuto = await scanTextContent({
      content: sample,
      cwd: allowed,
      allowedRoots: [allowed],
    })
    expect(noAuto.summary.configPath).toBeNull()
    expect(noAuto.summary.allowlistedCount).toBe(0)
    expect(noAuto.summary.customRuleCount).toBe(0)
    expect(noAuto.findings.some((f) => f.ruleId === 'file-path')).toBe(true)

    // Auto-discovery enabled: loads maskrail.config.json in cwd
    const withAuto = await redactTextContent({
      content: sample,
      cwd: allowed,
      allowedRoots: [allowed],
      allowAutoDiscovery: true,
    })
    expect(withAuto.configPath).toContain('maskrail.config.json')
    expect(withAuto.allowlistedCount).toBe(2)
    expect(withAuto.disabledPackIds).toEqual(['nginx'])
    expect(withAuto.disabledRuleIds).toEqual(['file-path'])
    expect(withAuto.customRuleCount).toBe(1)
    expect(withAuto.output).toContain(allowedToken)
    expect(withAuto.output).toContain('alice@example.com')
    expect(withAuto.output).not.toContain(keptToken)
    expect(withAuto.output).not.toContain(customToken)
    expect(withAuto.output).toContain('[REDACTED_ACME_TOKEN_1]')
    expect(withAuto.output).toContain('/Users/alice/app/server.ts')
  })

  it('falls back to .maskrailrc.json during auto-discovery and blocks symlink configs escaping allowedRoots', async () => {
    const { allowed, outside } = await makeTempTree()
    const rcPath = join(allowed, '.maskrailrc.json')
    await writeFile(rcPath, JSON.stringify({ disabledRuleIds: ['ipv4'] }), 'utf8')

    const rcLoaded = await loadMaskRailConfig({
      cwd: allowed,
      allowedRoots: [allowed],
      allowAutoDiscovery: true,
    })
    expect(rcLoaded.configPath).toContain('.maskrailrc.json')
    expect(rcLoaded.disabledRuleIds).toEqual(['ipv4'])

    const outsideCfg = join(outside, 'escaped.json')
    await writeFile(outsideCfg, JSON.stringify({ disabledRuleIds: ['ipv4'] }), 'utf8')
    await symlink(outsideCfg, join(allowed, 'maskrail.config.json'))

    await expect(
      loadMaskRailConfig({
        cwd: allowed,
        allowedRoots: [allowed],
        allowAutoDiscovery: true,
      }),
    ).rejects.toThrow('configPath is outside MASKRAIL_ALLOWED_ROOTS')
  })
})

describe('directory batch scanning and redaction', () => {
  it('skips symlinks, .git, node_modules, binary, invalid UTF-8, oversized, ignored files, and nested outputDir', async () => {
    const { allowed, outside } = await makeTempTree()
    const inputDir = join(allowed, 'workspace')
    const nestedOutDir = join(inputDir, 'sanitized-out')
    await mkdir(join(inputDir, 'src'), { recursive: true })
    await mkdir(join(inputDir, '.git'), { recursive: true })
    await mkdir(join(inputDir, 'node_modules', 'pkg'), { recursive: true })
    await mkdir(join(inputDir, 'fixtures'), { recursive: true })

    const tokenA = makeSyntheticBearer('dirA11223344')
    const tokenB = makeSyntheticBearer('dirB55667788')
    const outsideSecret = makeSyntheticBearer('outside999999')

    await writeFile(join(inputDir, 'app.log'), `Authorization: Bearer ${tokenA}\n`, 'utf8')
    await writeFile(join(inputDir, 'src', 'sub.log'), `Authorization: Bearer ${tokenB}\n`, 'utf8')
    await writeFile(join(inputDir, 'src', 'notes.md'), 'clean documentation line\n', 'utf8')
    await writeFile(join(inputDir, '.git', 'config.log'), `Authorization: Bearer ${tokenA}\n`, 'utf8')
    await writeFile(join(inputDir, 'node_modules', 'pkg', 'dep.log'), `Authorization: Bearer ${tokenA}\n`, 'utf8')
    await writeFile(join(inputDir, 'fixtures', 'skip.log'), `Authorization: Bearer ${tokenA}\n`, 'utf8')
    await writeFile(join(inputDir, 'image.log'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a]))
    await writeFile(join(inputDir, 'corrupt.log'), Buffer.from([0x61, 0xff, 0xfe]))
    await writeFile(join(inputDir, 'huge.log'), 'a'.repeat(400), 'utf8')

    const outsideFile = join(outside, 'escape.log')
    await writeFile(outsideFile, `Authorization: Bearer ${outsideSecret}\n`, 'utf8')
    await symlink(outsideFile, join(inputDir, 'linked.log'))
    await symlink(outside, join(inputDir, 'linked-dir'))

    const configPath = join(allowed, 'batch.config.json')
    await writeFile(
      configPath,
      JSON.stringify({
        allowlist: {
          ignorePaths: ['fixtures/**'],
        },
      }),
      'utf8',
    )

    const scanRes = await scanLocalDirectory({
      inputDir,
      glob: '**/*.log',
      maxBytes: 256,
      configPath,
      allowedRoots: [allowed],
    })

    const serializedScan = JSON.stringify(scanRes)
    expect(serializedScan).not.toContain(tokenA)
    expect(serializedScan).not.toContain(tokenB)
    expect(serializedScan).not.toContain(outsideSecret)

    expect(scanRes.scannedFiles).toBe(2)
    expect(scanRes.filesWithFindings).toBe(2)
    expect(scanRes.findingCount).toBe(2)
    expect(scanRes.skippedSymlinks).toBe(2)
    expect(scanRes.skippedBinary).toBe(1)
    expect(scanRes.skippedInvalidUtf8).toBe(1)
    expect(scanRes.skippedOversized).toBe(1)
    expect(scanRes.skippedIgnored).toBe(1)
    expect(scanRes.files.map((f) => f.path)).toEqual(['app.log', 'src/sub.log'])

    // Refuses outputDir === inputDir
    await expect(
      redactLocalDirectory({
        inputDir,
        outputDir: inputDir,
        allowedRoots: [allowed],
      }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'SAME_INPUT_OUTPUT_DIR' }))

    // Nested outputDir inside inputDir is excluded from traversal and written cleanly
    const redactRes = await redactLocalDirectory({
      inputDir,
      outputDir: nestedOutDir,
      glob: '**/*.log',
      maxBytes: 256,
      configPath,
      allowedRoots: [allowed],
    })

    expect(JSON.stringify(redactRes)).not.toContain(tokenA)
    expect(JSON.stringify(redactRes)).not.toContain(tokenB)
    expect(redactRes.writtenFiles).toBe(2)
    expect(redactRes.appliedFindingCount).toBe(2)

    const redactedApp = await readFile(join(nestedOutDir, 'app.log'), 'utf8')
    const redactedSub = await readFile(join(nestedOutDir, 'src', 'sub.log'), 'utf8')
    expect(redactedApp).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(redactedApp).not.toContain(tokenA)
    expect(redactedSub).toContain('[REDACTED_AUTHORIZATION_1]')
    expect(redactedSub).not.toContain(tokenB)

    // Planted symlink inside a pre-existing outputDir is rejected before writing
    const preExistingOut = join(allowed, 'pre-existing-out')
    await mkdir(preExistingOut)
    await symlink(outside, join(preExistingOut, 'src'))
    await expect(
      redactLocalDirectory({
        inputDir,
        outputDir: preExistingOut,
        glob: '**/*.log',
        maxBytes: 256,
        configPath,
        allowedRoots: [allowed],
      }),
    ).rejects.toThrow('outside MASKRAIL_ALLOWED_ROOTS')
  })
})

describe('regression coverage for boundary, pattern, filesystem, rule-pack, and type invariants', () => {
  it('rejects custom rule ids that collide with built-in rule ids with INVALID_CUSTOM_RULE', async () => {
    const { allowed } = await makeTempTree()
    const collisionConfig = join(allowed, 'collision.config.json')
    await writeFile(
      collisionConfig,
      JSON.stringify({
        customRules: [
          {
            id: 'authorization-header',
            name: 'Colliding Custom Rule',
            pattern: 'ACME_SECRET_[A-Z0-9]{16}',
            risk: 'high',
            placeholder: 'ACME_SECRET',
          },
        ],
      }),
      'utf8',
    )

    await expect(
      loadMaskRailConfig({ configPath: collisionConfig, allowedRoots: [allowed] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'INVALID_CUSTOM_RULE' }))

    await expect(
      scanTextContent({
        content: 'ACME_SECRET_1234567890ABCDEF',
        configPath: collisionConfig,
        allowedRoots: [allowed],
      }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'INVALID_CUSTOM_RULE' }))
  })

  it('parses getAllowedRootsFromEnv without resolving empty segments to cwd and fails closed on blank/separator-only input', () => {
    expect(getAllowedRootsFromEnv(undefined)).toBeUndefined()
    expect(getAllowedRootsFromEnv('')).toBeUndefined()

    const trailing = getAllowedRootsFromEnv(`/tmp/only${delimiter}`)
    expect(trailing).toEqual([resolve('/tmp/only')])
    expect(trailing).not.toContain(process.cwd())

    const leading = getAllowedRootsFromEnv(`${delimiter}/tmp/only`)
    expect(leading).toEqual([resolve('/tmp/only')])
    expect(leading).not.toContain(process.cwd())

    expect(() => getAllowedRootsFromEnv('   ')).toThrowError(
      expect.objectContaining({ code: 'INVALID_ALLOWED_ROOTS' }),
    )
    expect(() => getAllowedRootsFromEnv(delimiter)).toThrowError(
      expect.objectContaining({ code: 'INVALID_ALLOWED_ROOTS' }),
    )
  })

  it('bounds compileGlob, collapses repeated wildcard segments in under 5ms, and supports safe single-level brace globs', () => {
    expect(() => compileGlob('a'.repeat(257))).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('**/*.{log,env')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('**/*.log}')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('**/*.{log,{env,txt}}')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('**/*.{}')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('**/*.{log,}')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    expect(() => compileGlob('**/*.{,env}')).toThrowError(expect.objectContaining({ code: 'INVALID_GLOB' }))
    const seventeenAlts = Array.from({ length: 17 }, (_, i) => `e${i}`).join(',')
    expect(() => compileGlob(`**/*.{${seventeenAlts}}`)).toThrowError(
      expect.objectContaining({ code: 'INVALID_GLOB' }),
    )

    // Reject combinatorial alternating ** and multi-* within a single segment
    const alternatingDoubleStars = `${'**/a/'.repeat(12)}z.log`
    expect(() => compileGlob(alternatingDoubleStars)).toThrowError(
      expect.objectContaining({ code: 'INVALID_GLOB' }),
    )
    expect(() => compileGlob('**/a/**/b/**/c.log')).toThrowError(
      expect.objectContaining({ code: 'INVALID_GLOB' }),
    )
    expect(() => compileGlob('*a*a*a*az')).toThrowError(
      expect.objectContaining({ code: 'INVALID_GLOB' }),
    )
    expect(() => compileGlob('foo*bar{a*b,c}*baz')).toThrowError(
      expect.objectContaining({ code: 'INVALID_GLOB' }),
    )
    expect(() => compileGlob('**/a/{**/b/**,c}')).toThrowError(
      expect.objectContaining({ code: 'INVALID_GLOB' }),
    )

    // Safe multi-segment globs and brace enumeration remain supported and fast
    const multiSeg = compileGlob('a/*/b/*/c/*.{log,env}')
    expect(multiSeg.test('a/x/b/y/c/app.log')).toBe(true)
    expect(multiSeg.test('a/x/b/y/c/prod.env')).toBe(true)
    expect(multiSeg.test('a/x/b/y/c/notes.txt')).toBe(false)

    const twoDoubleStars = compileGlob('**/logs/**/app-*.log')
    expect(twoDoubleStars.test('svc/logs/2026/app-1.log')).toBe(true)

    // Safe single-level brace enumeration
    const logOrEnv = compileGlob('**/*.{log,env}')
    expect(logOrEnv.test('app.log')).toBe(true)
    expect(logOrEnv.test('nested/dir/app.log')).toBe(true)
    expect(logOrEnv.test('.env')).toBe(true)
    expect(logOrEnv.test('config/.env')).toBe(true)
    expect(logOrEnv.test('config/prod.env')).toBe(true)
    expect(logOrEnv.test('notes.txt')).toBe(false)

    // Collapses *** -> **
    const tripleStar = compileGlob('***/*.log')
    expect(tripleStar.test('a/b/c.log')).toBe(true)

    // 65-char repeated **/ glob collapses cleanly and executes in < 5ms
    const repeatedGlob = `${'**/'.repeat(21)}ab`
    expect(repeatedGlob.length).toBe(65)
    const compiled = compileGlob(repeatedGlob)
    const testInput = `${'a/'.repeat(30)}nomatch`
    const start = performance.now()
    expect(compiled.test(testInput)).toBe(false)
    const elapsedMs = performance.now() - start
    expect(elapsedMs).toBeLessThan(5)
  })

  it('rejects unbounded wildcards, variable/unbounded lookaheads, non-trailing unbounded quantifiers, polynomial backtracking, and overly broad prose patterns while allowing valid custom rules', () => {
    const rejected = [
      'SECRET_.*a.*b.*c.*X',
      '[a-zA-Z0-9]+_?[a-zA-Z0-9]+_?[a-zA-Z0-9]+_END',
      '(?=[a-z]+X)[a-z]+Y',
      '(?![a-z]*X)[a-z]+Y',
      '.{2,1000}',
      '.{2,200}',
      '[^\\n]{2,}',
      'PREFIX_.+SUFFIX',
      'PREFIX_[\\s\\S]*SUFFIX',
      'PREFIX_[\\s\\S]+SUFFIX',
      'PREFIX_[^\\n]*SUFFIX',
      'PREFIX_[^\\n]+SUFFIX',
      '(?:.)+',
      '[a-z]+X',
      '(?:ab)+X',
      '\\b\\S+X',
      '[a-z]+(?=X)',
      '([a-z]+)X',
      'PREFIX_[A-Z0-9]{1,257}',
    ]
    for (const pattern of rejected) {
      expect(() => validateCustomRulePattern(pattern), `expected reject for ${pattern}`).toThrowError(
        expect.objectContaining({ code: 'INVALID_CUSTOM_RULE' }),
      )
    }

    const accepted = [
      'ACME_SECRET_[A-Z0-9]{16}',
      'CORP_KEY_[A-Za-z0-9_-]{8,32}',
      'CORP_[A-Za-z0-9_]{8,64}_END',
      'INTERNAL_[A-Z]{3,8}_[0-9]{4,12}',
      'MY_PREFIX_[A-F0-9]+',
      'MY_PREFIX_[A-F0-9]+\\b',
      '^MY_PREFIX_[A-F0-9]+$',
    ]
    for (const pattern of accepted) {
      expect(() => validateCustomRulePattern(pattern), `expected accept for ${pattern}`).not.toThrow()
    }
  })

  it('rejects outputDir when it is an ancestor directory of inputDir', async () => {
    const { allowed } = await makeTempTree()
    const parentDir = join(allowed, 'workspace')
    const nestedInputDir = join(parentDir, 'logs', 'service')
    await mkdir(nestedInputDir, { recursive: true })
    await writeFile(join(nestedInputDir, 'app.log'), `Authorization: Bearer ${makeSyntheticBearer()}\n`, 'utf8')

    await expect(
      redactLocalDirectory({
        inputDir: nestedInputDir,
        outputDir: join(parentDir, 'logs'),
        allowedRoots: [allowed],
      }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'SAME_INPUT_OUTPUT_DIR' }))

    await expect(
      redactLocalDirectory({
        inputDir: nestedInputDir,
        outputDir: parentDir,
        allowedRoots: [allowed],
      }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'SAME_INPUT_OUTPUT_DIR' }))

    // Pre-existing nested outputDir is pruned by (dev, ino) even when passed with alternate casing on case-insensitive filesystems
    const existingNestedOut = join(nestedInputDir, 'existing-out')
    await mkdir(existingNestedOut)
    await writeFile(
      join(existingNestedOut, 'prior.log'),
      `Authorization: Bearer ${makeSyntheticBearer('prior99887766')}\n`,
      'utf8',
    )
    const requestedOutDir =
      process.platform === 'darwin' || process.platform === 'win32'
        ? join(nestedInputDir, 'EXISTING-OUT')
        : existingNestedOut
    const nestedRes = await redactLocalDirectory({
      inputDir: nestedInputDir,
      outputDir: requestedOutDir,
      glob: '**/*.log',
      allowedRoots: [allowed],
    })
    expect(nestedRes.scannedFiles).toBe(1)
    expect(nestedRes.files.map((f) => f.path)).toEqual(['app.log'])
  })

  it('fails fast with NOT_A_FILE on FIFO inputs and INVALID_CONFIG_FILE on FIFO configs without blocking', async () => {
    if (process.platform === 'win32') {
      return
    }
    const { allowed } = await makeTempTree()
    const fifoInput = join(allowed, 'pipe.log')
    const fifoConfig = join(allowed, 'pipe.json')
    await execFileAsync('mkfifo', [fifoInput])
    await execFileAsync('mkfifo', [fifoConfig])

    await expect(
      scanLocalTextFile({ inputPath: fifoInput, allowedRoots: [allowed] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'NOT_A_FILE' }))

    await expect(
      loadMaskRailConfig({ configPath: fifoConfig, allowedRoots: [allowed] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'INVALID_CONFIG_FILE' }))
  })

  it('writes brand-new output files directly under /tmp on POSIX both without allowedRoots and with allowedRoots: ["/tmp"]', async () => {
    if (process.platform === 'win32') {
      return
    }
    const { allowed } = await makeTempTree()
    const token = makeSyntheticBearer('tmpwrite1234')
    const input = join(allowed, 'source.log')
    await writeFile(input, `Authorization: Bearer ${token}\n`, 'utf8')

    const suffix = `${process.pid}-${randomBytes(6).toString('hex')}`
    const outNoRoots = `/tmp/maskrail-tmp-noroots-${suffix}.log`
    const outWithRoots = `/tmp/maskrail-tmp-roots-${suffix}.log`
    const inputInTmp = `/tmp/maskrail-tmp-in-${suffix}.log`
    await writeFile(inputInTmp, `Authorization: Bearer ${token}\n`, 'utf8')

    try {
      const resNoRoots = await redactLocalTextFile({
        inputPath: input,
        outputPath: outNoRoots,
      })
      expect(resNoRoots.appliedFindingCount).toBe(1)
      const contentNoRoots = await readFile(outNoRoots, 'utf8')
      expect(contentNoRoots).toContain('[REDACTED_AUTHORIZATION_1]')
      expect(contentNoRoots).not.toContain(token)

      const resWithRoots = await redactLocalTextFile({
        inputPath: inputInTmp,
        outputPath: outWithRoots,
        allowedRoots: ['/tmp'],
      })
      expect(resWithRoots.appliedFindingCount).toBe(1)
      const contentWithRoots = await readFile(outWithRoots, 'utf8')
      expect(contentWithRoots).toContain('[REDACTED_AUTHORIZATION_1]')
      expect(contentWithRoots).not.toContain(token)

      // Symlinked authorized allowedRoot succeeds, while a final output file symlink is still rejected
      const realRoot = join(allowed, 'real-root')
      const linkRoot = join(allowed, 'link-root')
      await mkdir(realRoot)
      await symlink(realRoot, linkRoot)
      const rootInput = join(linkRoot, 'in.log')
      const rootOutput = join(linkRoot, 'out.log')
      await writeFile(rootInput, `Authorization: Bearer ${token}\n`, 'utf8')
      const resSymlinkRoot = await redactLocalTextFile({
        inputPath: rootInput,
        outputPath: rootOutput,
        allowedRoots: [linkRoot],
      })
      expect(resSymlinkRoot.appliedFindingCount).toBe(1)

      const finalTarget = join(realRoot, 'real-target.log')
      const finalLink = join(realRoot, 'final-link.log')
      await writeFile(finalTarget, 'existing\n', 'utf8')
      await symlink(finalTarget, finalLink)
      await expect(
        redactLocalTextFile({
          inputPath: rootInput,
          outputPath: finalLink,
          allowedRoots: [linkRoot],
          overwrite: true,
        }),
      ).rejects.toThrowError(expect.objectContaining({ code: 'SYMLINK_NOT_ALLOWED' }))
    } finally {
      await unlink(outNoRoots).catch(() => {})
      await unlink(outWithRoots).catch(() => {})
      await unlink(inputInTmp).catch(() => {})
    }
  })

  it('fails closed on unknown rulePackIds, unknown disabledPackIds, and empty effective rule sets', async () => {
    const { allowed } = await makeTempTree()
    const emptyDir = join(allowed, 'empty-dir')
    await mkdir(emptyDir)

    await expect(
      scanTextContent({ content: 'hello', rulePackIds: ['nonexistent-pack'] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'UNKNOWN_RULE_PACK' }))

    await expect(
      scanTextContent({ content: 'hello', rulePackIds: [] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'EMPTY_RULE_SET' }))

    await expect(
      scanLocalDirectory({ inputDir: emptyDir, rulePackIds: ['nonexistent-pack'], allowedRoots: [allowed] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'UNKNOWN_RULE_PACK' }))

    const badDisabledConfig = join(allowed, 'bad-disabled.config.json')
    await writeFile(badDisabledConfig, JSON.stringify({ disabledPackIds: ['does-not-exist'] }), 'utf8')
    await expect(
      loadMaskRailConfig({ configPath: badDisabledConfig, allowedRoots: [allowed] }),
    ).rejects.toThrowError(expect.objectContaining({ code: 'UNKNOWN_RULE_PACK' }))
  })

  it('renumbers placeholders consecutively starting at _1 after allowlist and minRisk filtering', async () => {
    const { allowed } = await makeTempTree()
    const skippedToken = makeSyntheticBearer('skip00001111')
    const keptTokenA = makeSyntheticBearer('keep22223333')
    const keptTokenB = makeSyntheticBearer('keep44445555')
    const allowlistedHeader = `Authorization: Bearer ${skippedToken}`

    const cfgPath = join(allowed, 'renumber.config.json')
    await writeFile(
      cfgPath,
      JSON.stringify({
        allowlist: {
          hashes: [sha256FindingValue(allowlistedHeader)],
        },
      }),
      'utf8',
    )

    const text = [
      allowlistedHeader,
      `Authorization: Bearer ${keptTokenA}`,
      `Authorization: Bearer ${keptTokenB}`,
      'client_ip=203.0.113.42',
    ].join('\n')

    const redacted = await redactTextContent({
      content: text,
      configPath: cfgPath,
      allowedRoots: [allowed],
      minRisk: 'high',
    })

    expect(redacted.allowlistedCount).toBe(1)
    expect(redacted.findingCount).toBe(2)
    expect(redacted.output).toContain(allowlistedHeader)
    expect(redacted.output).toContain('Authorization: [REDACTED_AUTHORIZATION_1]')
    expect(redacted.output).toContain('Authorization: [REDACTED_AUTHORIZATION_2]')
    expect(redacted.output).not.toContain('[REDACTED_AUTHORIZATION_3]')
    expect(redacted.output).not.toContain(keptTokenA)
    expect(redacted.output).not.toContain(keptTokenB)
    expect(redacted.output).toContain('client_ip=203.0.113.42')

    // Specifically verify single remaining hit becomes _1 and NOT _2
    const singleKept = await redactTextContent({
      content: [allowlistedHeader, `Authorization: Bearer ${keptTokenA}`].join('\n'),
      configPath: cfgPath,
      allowedRoots: [allowed],
    })
    expect(singleKept.output).toContain('Authorization: [REDACTED_AUTHORIZATION_1]')
    expect(singleKept.output).not.toContain('[REDACTED_AUTHORIZATION_2]')
  })

  it('keeps runtime exports of src/index.js in exact parity with src/index.d.ts', async () => {
    const dtsSource = await readFile(join(__dirname, './index.d.ts'), 'utf8')
    const dtsExports = new Set<string>()
    for (const match of dtsSource.matchAll(/^export\s+(?:const|function)\s+([A-Za-z0-9_]+)/gm)) {
      dtsExports.add(match[1])
    }
    const runtimeExports = Object.keys(localFilesExports).sort()
    expect(runtimeExports).not.toContain('loadMaskRailModules')
    expect(runtimeExports).toEqual([...dtsExports].sort())
  })

  it('allows filenames starting with ".." inside allowedRoots via segment-safe isWithinRoot', async () => {
    const { allowed } = await makeTempTree()
    const dotDotEnv = join(allowed, '..env')
    const token = makeSyntheticBearer('dotdotenv1234')
    await writeFile(dotDotEnv, `Authorization: Bearer ${token}\n`, 'utf8')

    expect(isWithinRoot(dotDotEnv, allowed)).toBe(true)
    expect(isWithinRoot(dirname(allowed), allowed)).toBe(false)
    expect(isWithinRoot(join(dirname(allowed), 'allowed2', 'file.log'), allowed)).toBe(false)

    const scan = await scanLocalTextFile({ inputPath: dotDotEnv, allowedRoots: [allowed] })
    expect(scan.summary.findingCount).toBe(1)
  })
})
