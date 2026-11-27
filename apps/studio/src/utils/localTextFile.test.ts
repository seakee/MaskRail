import { describe, expect, it } from 'vitest'
import { MAX_LOCAL_TEXT_FILE_BYTES, readLocalTextFile } from './localTextFile'

describe('readLocalTextFile', () => {
  it('reads supported UTF-8 text files locally', async () => {
    const file = new File(['hello\n世界'], 'server.log', { type: 'text/plain' })

    await expect(readLocalTextFile(file)).resolves.toMatchObject({
      name: 'server.log',
      text: 'hello\n世界',
    })
  })

  it('rejects unsupported files', async () => {
    const file = new File(['binary'], 'archive.zip', { type: 'application/zip' })

    await expect(readLocalTextFile(file)).rejects.toMatchObject({ code: 'unsupported' })
  })

  it('rejects files above the local size limit before reading', async () => {
    const file = new File([new Uint8Array(MAX_LOCAL_TEXT_FILE_BYTES + 1)], 'large.log', { type: 'text/plain' })

    await expect(readLocalTextFile(file)).rejects.toMatchObject({ code: 'too-large' })
  })

  it('rejects invalid UTF-8 bytes', async () => {
    const file = new File([new Uint8Array([0xff, 0xfe, 0xfd])], 'invalid.log', { type: 'text/plain' })

    await expect(readLocalTextFile(file)).rejects.toMatchObject({ code: 'invalid-utf8' })
  })
})
