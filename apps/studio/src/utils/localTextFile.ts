export const MAX_LOCAL_TEXT_FILE_BYTES = 5 * 1024 * 1024

const allowedExtensions = new Set(['.env', '.har', '.json', '.log', '.md', '.toml', '.txt', '.yaml', '.yml'])
const allowedMimeTypes = new Set([
  '',
  'application/har+json',
  'application/json',
  'application/toml',
  'application/yaml',
  'text/markdown',
  'text/plain',
  'text/toml',
  'text/yaml',
])

export type LocalTextFileErrorCode = 'too-large' | 'unsupported' | 'invalid-utf8' | 'read-failed'

export class LocalTextFileError extends Error {
  constructor(readonly code: LocalTextFileErrorCode) {
    super(code)
    this.name = 'LocalTextFileError'
  }
}

function extensionOf(name: string) {
  const normalized = name.toLowerCase()
  if (normalized === '.env') {
    return '.env'
  }
  const dotIndex = normalized.lastIndexOf('.')
  return dotIndex >= 0 ? normalized.slice(dotIndex) : ''
}

export async function readLocalTextFile(file: File) {
  if (file.size > MAX_LOCAL_TEXT_FILE_BYTES) {
    throw new LocalTextFileError('too-large')
  }

  const extension = extensionOf(file.name)
  if (!allowedExtensions.has(extension) && !allowedMimeTypes.has(file.type.toLowerCase())) {
    throw new LocalTextFileError('unsupported')
  }

  try {
    const bytes = await file.arrayBuffer()
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return { name: file.name, size: file.size, text }
  } catch (error) {
    if (error instanceof LocalTextFileError) {
      throw error
    }
    if (error instanceof TypeError) {
      throw new LocalTextFileError('invalid-utf8')
    }
    throw new LocalTextFileError('read-failed')
  }
}
