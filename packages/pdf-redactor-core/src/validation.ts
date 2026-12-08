import { LocalPdfError, type PdfFileLike, type PdfValidationLimits } from './types.js'

export const DEFAULT_PDF_LIMITS: PdfValidationLimits = {
  maxBytes: 30 * 1024 * 1024, // 30 MiB
  maxPages: 40,
  maxRenderPixels: 16_000_000, // 16 MP per rendered page canvas
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] // "%PDF-"
const MAX_MAGIC_SCAN_BYTES = 1024

/**
 * Checks whether `bytes` contains a valid `%PDF-` signature within the first 1024 bytes
 * (per PDF specification allowance for leading header bytes).
 */
export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC.length) {
    return false
  }
  const scanLimit = Math.min(bytes.byteLength - PDF_MAGIC.length, MAX_MAGIC_SCAN_BYTES)
  for (let offset = 0; offset <= scanLimit; offset++) {
    let matched = true
    for (let i = 0; i < PDF_MAGIC.length; i++) {
      if (bytes[offset + i] !== PDF_MAGIC[i]) {
        matched = false
        break
      }
    }
    if (matched) {
      return true
    }
  }
  return false
}

export function validateLocalPdfFile(
  file: PdfFileLike,
  limits: PdfValidationLimits = DEFAULT_PDF_LIMITS,
): void {
  const mime = (file.type || '').toLowerCase().trim()
  const lowerName = (file.name || '').toLowerCase().trim()
  const isPdfMime = mime === 'application/pdf' || mime === 'application/x-pdf'
  const isPdfExt = lowerName.endsWith('.pdf')

  if (!isPdfMime && !(mime === '' && isPdfExt) && !isPdfExt) {
    throw new LocalPdfError(
      'unsupported-type',
      `Unsupported file "${file.name || 'unknown'}". Only local PDF files (.pdf) are supported.`,
    )
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new LocalPdfError('decode-failed', 'The selected PDF file is empty.')
  }

  if (file.size > limits.maxBytes) {
    const maxMiB = Math.round(limits.maxBytes / (1024 * 1024))
    throw new LocalPdfError(
      'file-too-large',
      `PDF exceeds the ${maxMiB} MiB browser safety limit.`,
    )
  }
}

export function validatePdfBytes(
  bytes: Uint8Array,
  limits: PdfValidationLimits = DEFAULT_PDF_LIMITS,
): void {
  if (bytes.byteLength === 0) {
    throw new LocalPdfError('decode-failed', 'PDF byte buffer is empty.')
  }
  if (bytes.byteLength > limits.maxBytes) {
    const maxMiB = Math.round(limits.maxBytes / (1024 * 1024))
    throw new LocalPdfError(
      'file-too-large',
      `PDF exceeds the ${maxMiB} MiB browser safety limit.`,
    )
  }
  if (!hasPdfMagicHeader(bytes)) {
    throw new LocalPdfError(
      'invalid-header',
      'File does not contain a valid %PDF- header.',
    )
  }
}

export function validatePdfPageCount(
  numPages: number,
  limits: PdfValidationLimits = DEFAULT_PDF_LIMITS,
): void {
  if (!Number.isInteger(numPages) || numPages <= 0) {
    throw new LocalPdfError('decode-failed', 'PDF document contains zero readable pages.')
  }
  if (numPages > limits.maxPages) {
    throw new LocalPdfError(
      'too-many-pages',
      `PDF has ${numPages} pages, exceeding the ${limits.maxPages}-page browser memory limit.`,
    )
  }
}

/**
 * Generates a safe sanitized output filename ending in `.redacted.pdf`.
 */
export function buildSanitizedPdfFilename(originalName: string): string {
  const trimmed = (originalName || '').trim()
  const baseOnly = trimmed.split(/[\\/]/).pop() ?? ''
  const withoutExt = baseOnly.replace(/\.pdf$/i, '')
  const cleaned = withoutExt
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\.redacted$/i, '')
  const stem = cleaned.length > 0 ? cleaned.slice(0, 80) : 'document'
  return `${stem}.redacted.pdf`
}
