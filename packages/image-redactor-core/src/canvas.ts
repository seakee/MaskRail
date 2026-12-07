import { applyRedactionsToImageData } from './pixels.js'
import {
  LocalImageError,
  type ExportFormat,
  type ExportImageOptions,
  type ImageValidationLimits,
  type RedactionRegion,
} from './types.js'

export const DEFAULT_IMAGE_LIMITS: ImageValidationLimits = {
  maxBytes: 25 * 1024 * 1024, // 25 MiB
  maxPixels: 40_000_000, // 40 MP
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
}

const MIME_TO_EXTENSION: Record<ExportFormat, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
}

export interface FileLike {
  name: string
  type: string
  size: number
}

/**
 * Validates file MIME type and byte size before decoding.
 */
export function validateLocalImageFile(
  file: FileLike,
  limits: ImageValidationLimits = DEFAULT_IMAGE_LIMITS,
): void {
  const normalizedType = file.type.toLowerCase()
  if (!limits.allowedMimeTypes.includes(normalizedType)) {
    throw new LocalImageError(
      'unsupported-type',
      `Unsupported image type "${file.type || 'unknown'}". Allowed: ${limits.allowedMimeTypes.join(', ')}.`,
    )
  }

  if (file.size > limits.maxBytes) {
    throw new LocalImageError(
      'file-too-large',
      `Image file size (${file.size} bytes) exceeds limit (${limits.maxBytes} bytes).`,
    )
  }
}

/**
 * Validates decoded pixel dimensions to guard against decompression bombs / OOM.
 */
export function validateImageDimensions(
  width: number,
  height: number,
  limits: ImageValidationLimits = DEFAULT_IMAGE_LIMITS,
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new LocalImageError('decode-failed', 'Decoded image has invalid dimensions.')
  }
  if (width * height > limits.maxPixels) {
    throw new LocalImageError(
      'dimensions-too-large',
      `Image pixel count (${width}x${height}) exceeds limit (${limits.maxPixels} pixels).`,
    )
  }
}

/**
 * Builds a clean sanitized filename preserving the base name while swapping
 * the extension to match the re-encoded export format.
 */
export function buildSanitizedFilename(originalName: string, format: ExportFormat): string {
  const ext = MIME_TO_EXTENSION[format]
  const trimmed = originalName.trim()
  const base = trimmed
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/\.redacted$/i, '')
    .replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return `${base || 'image'}.redacted.${ext}`
}

/**
 * Decodes a local browser File/Blob into an HTMLImageElement without uploading
 * any bytes off-device, and validates pixel bounds.
 */
export async function decodeLocalImageFile(
  file: File,
  limits: ImageValidationLimits = DEFAULT_IMAGE_LIMITS,
): Promise<HTMLImageElement> {
  validateLocalImageFile(file, limits)

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.decoding = 'async'
      element.onload = () => resolve(element)
      element.onerror = () => reject(new LocalImageError('decode-failed', 'Failed to decode local image file.'))
      element.src = objectUrl
    })

    validateImageDimensions(img.naturalWidth, img.naturalHeight, limits)
    return img
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export type CanvasImageSourceLike = HTMLImageElement | HTMLCanvasElement | ImageBitmap

function getSourceDimensions(source: CanvasImageSourceLike): { width: number; height: number } {
  if ('naturalWidth' in source) {
    return { width: source.naturalWidth, height: source.naturalHeight }
  }
  return { width: source.width, height: source.height }
}

/**
 * Renders the source image onto `canvas` and applies all redaction regions
 * sequentially via the pure pixel engine.
 *
 * Drawing onto a clean canvas and replacing the pixels guarantees that
 * subsequent exports contain only the redacted raster and zero original EXIF
 * metadata or unredacted embedded thumbnails.
 */
export function renderRedactedCanvas(
  canvas: HTMLCanvasElement,
  source: CanvasImageSourceLike,
  regions: readonly RedactionRegion[],
): void {
  const { width, height } = getSourceDimensions(source)
  if (width <= 0 || height <= 0) {
    throw new LocalImageError('decode-failed', 'Source image has zero width or height.')
  }

  if (canvas.width !== width) {
    canvas.width = width
  }
  if (canvas.height !== height) {
    canvas.height = height
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    throw new LocalImageError('export-failed', '2D canvas rendering context is unavailable.')
  }

  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(source, 0, 0, width, height)

  if (regions.length === 0) {
    return
  }

  const rawImageData = ctx.getImageData(0, 0, width, height)
  const redacted = applyRedactionsToImageData(rawImageData, regions)
  const output = new ImageData(new Uint8ClampedArray(redacted.data), redacted.width, redacted.height)
  ctx.putImageData(output, 0, 0)
}

/**
 * Re-encodes a redacted canvas into a clean Blob (`image/png`, `image/webp`, or
 * `image/jpeg`). When exporting JPEG, transparent pixels are flattened onto an
 * opaque background canvas (`jpegBackground`, default `#ffffff`).
 */
export async function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  options: ExportImageOptions,
): Promise<Blob> {
  const { format, quality = 0.92, jpegBackground = '#ffffff' } = options

  let targetCanvas = canvas
  if (format === 'image/jpeg') {
    const flattened = document.createElement('canvas')
    flattened.width = canvas.width
    flattened.height = canvas.height
    const ctx = flattened.getContext('2d')
    if (!ctx) {
      throw new LocalImageError('export-failed', '2D canvas rendering context is unavailable.')
    }
    ctx.fillStyle = jpegBackground
    ctx.fillRect(0, 0, flattened.width, flattened.height)
    ctx.drawImage(canvas, 0, 0)
    targetCanvas = flattened
  }

  const clampedQuality = Math.min(1, Math.max(0.1, quality))
  const blob = await new Promise<Blob | null>((resolve) => {
    targetCanvas.toBlob(resolve, format, format === 'image/png' ? undefined : clampedQuality)
  })

  if (!blob) {
    throw new LocalImageError('export-failed', `Browser failed to encode canvas as ${format}.`)
  }

  return blob
}
