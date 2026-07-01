import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { redactLocalTextFile, scanLocalTextFile } from './index.js'

const tempDirs: string[] = []

async function makeTempTree() {
  const root = await mkdtemp(join(tmpdir(), 'maskrail-local-files-'))
  tempDirs.push(root)
  const allowed = join(root, 'allowed')
  const outside = join(root, 'outside')
  await mkdir(allowed)
  await mkdir(outside)
  return { allowed, outside }
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('local file allowed roots', () => {
  it('rejects input symlinks that resolve outside allowed roots', async () => {
    const { allowed, outside } = await makeTempTree()
    const outsideFile = join(outside, 'secret.log')
    const link = join(allowed, 'linked-secret.log')
    await writeFile(outsideFile, 'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890')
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
    await writeFile(input, 'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890')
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
    await writeFile(input, 'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890')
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
})
