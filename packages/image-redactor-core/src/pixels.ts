import { clipRectToCanvas } from './geometry.js'
import type { ImageDataLike, IntRect, RedactionRegion, RgbaColor } from './types.js'

export const DEFAULT_SOLID_COLOR: RgbaColor = { r: 9, g: 9, b: 11, a: 255 }
export const DEFAULT_MOSAIC_BLOCK_SIZE = 14
export const DEFAULT_BLUR_RADIUS = 12

const MIN_MOSAIC_BLOCK_SIZE = 4
const MAX_MOSAIC_BLOCK_SIZE = 64
const MIN_BLUR_RADIUS = 4
const MAX_BLUR_RADIUS = 48
const BLUR_PASSES = 3

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min
  }
  return Math.min(max, Math.max(min, Math.round(value)))
}

/**
 * Clones an ImageData-like pixel buffer without mutating the source.
 */
export function cloneImageDataLike(source: ImageDataLike): ImageDataLike {
  return {
    width: source.width,
    height: source.height,
    data: new Uint8ClampedArray(source.data),
  }
}

/**
 * Overwrites every pixel inside `rect` with an opaque solid fill (in place).
 */
export function applySolidRect(
  buffer: ImageDataLike,
  rect: IntRect,
  color: RgbaColor = DEFAULT_SOLID_COLOR,
): void {
  const { width: imgWidth, data } = buffer
  const r = clampInt(color.r, 0, 255)
  const g = clampInt(color.g, 0, 255)
  const b = clampInt(color.b, 0, 255)
  const a = clampInt(color.a, 0, 255)

  for (let y = rect.y; y < rect.y + rect.height; y++) {
    let offset = (y * imgWidth + rect.x) * 4
    for (let x = 0; x < rect.width; x++) {
      data[offset] = r
      data[offset + 1] = g
      data[offset + 2] = b
      data[offset + 3] = a
      offset += 4
    }
  }
}

/**
 * Applies deterministic block-averaged mosaic pixelation strictly inside `rect`
 * (in place). Partial edge blocks along the right and bottom borders are
 * averaged over their exact valid pixel counts so no pixels outside `rect`
 * are ever sampled.
 */
export function applyMosaicRect(
  buffer: ImageDataLike,
  rect: IntRect,
  blockSize = DEFAULT_MOSAIC_BLOCK_SIZE,
): void {
  const size = clampInt(blockSize, MIN_MOSAIC_BLOCK_SIZE, MAX_MOSAIC_BLOCK_SIZE)
  const { width: imgWidth, data } = buffer
  const endY = rect.y + rect.height
  const endX = rect.x + rect.width

  for (let by = rect.y; by < endY; by += size) {
    const blockEndY = Math.min(endY, by + size)
    for (let bx = rect.x; bx < endX; bx += size) {
      const blockEndX = Math.min(endX, bx + size)
      let sumR = 0
      let sumG = 0
      let sumB = 0
      let sumA = 0
      let count = 0

      for (let y = by; y < blockEndY; y++) {
        let offset = (y * imgWidth + bx) * 4
        for (let x = bx; x < blockEndX; x++) {
          sumR += data[offset]
          sumG += data[offset + 1]
          sumB += data[offset + 2]
          sumA += data[offset + 3]
          count++
          offset += 4
        }
      }

      if (count === 0) {
        continue
      }

      const avgR = Math.round(sumR / count)
      const avgG = Math.round(sumG / count)
      const avgB = Math.round(sumB / count)
      const avgA = Math.round(sumA / count)

      for (let y = by; y < blockEndY; y++) {
        let offset = (y * imgWidth + bx) * 4
        for (let x = bx; x < blockEndX; x++) {
          data[offset] = avgR
          data[offset + 1] = avgG
          data[offset + 2] = avgB
          data[offset + 3] = avgA
          offset += 4
        }
      }
    }
  }
}

/**
 * Applies a 3-pass sliding-window box blur strictly clamped inside `rect`
 * (in place). Sampling never leaves `rect`, preventing transparent feathering
 * or outside-pixel bleed, and runs in linear O(rect.width * rect.height) time.
 */
export function applyBlurRect(
  buffer: ImageDataLike,
  rect: IntRect,
  radius = DEFAULT_BLUR_RADIUS,
): void {
  const w = rect.width
  const h = rect.height
  if (w <= 1 && h <= 1) {
    return
  }

  const r = clampInt(radius, MIN_BLUR_RADIUS, MAX_BLUR_RADIUS)
  const win = r * 2 + 1
  const { width: imgWidth, data } = buffer

  const src = new Uint8ClampedArray(w * h * 4)
  const tmp = new Uint8ClampedArray(w * h * 4)

  // Extract sub-region from current working buffer (honors prior redactions).
  for (let row = 0; row < h; row++) {
    const srcOffset = ((rect.y + row) * imgWidth + rect.x) * 4
    src.set(data.subarray(srcOffset, srcOffset + w * 4), row * w * 4)
  }

  for (let pass = 0; pass < BLUR_PASSES; pass++) {
    // Horizontal pass: src -> tmp
    for (let row = 0; row < h; row++) {
      const rowBase = row * w * 4
      let sumR = 0
      let sumG = 0
      let sumB = 0
      let sumA = 0

      for (let k = -r; k <= r; k++) {
        const clampedCol = Math.min(w - 1, Math.max(0, k))
        const idx = rowBase + clampedCol * 4
        sumR += src[idx]
        sumG += src[idx + 1]
        sumB += src[idx + 2]
        sumA += src[idx + 3]
      }

      for (let col = 0; col < w; col++) {
        const dstIdx = rowBase + col * 4
        tmp[dstIdx] = Math.round(sumR / win)
        tmp[dstIdx + 1] = Math.round(sumG / win)
        tmp[dstIdx + 2] = Math.round(sumB / win)
        tmp[dstIdx + 3] = Math.round(sumA / win)

        const outCol = Math.max(0, col - r)
        const inCol = Math.min(w - 1, col + r + 1)
        const outIdx = rowBase + outCol * 4
        const inIdx = rowBase + inCol * 4
        sumR += src[inIdx] - src[outIdx]
        sumG += src[inIdx + 1] - src[outIdx + 1]
        sumB += src[inIdx + 2] - src[outIdx + 2]
        sumA += src[inIdx + 3] - src[outIdx + 3]
      }
    }

    // Vertical pass: tmp -> src
    for (let col = 0; col < w; col++) {
      let sumR = 0
      let sumG = 0
      let sumB = 0
      let sumA = 0

      for (let k = -r; k <= r; k++) {
        const clampedRow = Math.min(h - 1, Math.max(0, k))
        const idx = (clampedRow * w + col) * 4
        sumR += tmp[idx]
        sumG += tmp[idx + 1]
        sumB += tmp[idx + 2]
        sumA += tmp[idx + 3]
      }

      for (let row = 0; row < h; row++) {
        const dstIdx = (row * w + col) * 4
        src[dstIdx] = Math.round(sumR / win)
        src[dstIdx + 1] = Math.round(sumG / win)
        src[dstIdx + 2] = Math.round(sumB / win)
        src[dstIdx + 3] = Math.round(sumA / win)

        const outRow = Math.max(0, row - r)
        const inRow = Math.min(h - 1, row + r + 1)
        const outIdx = (outRow * w + col) * 4
        const inIdx = (inRow * w + col) * 4
        sumR += tmp[inIdx] - tmp[outIdx]
        sumG += tmp[inIdx + 1] - tmp[outIdx + 1]
        sumB += tmp[inIdx + 2] - tmp[outIdx + 2]
        sumA += tmp[inIdx + 3] - tmp[outIdx + 3]
      }
    }
  }

  // Write blurred sub-region back to the working buffer.
  for (let row = 0; row < h; row++) {
    const dstOffset = ((rect.y + row) * imgWidth + rect.x) * 4
    data.set(src.subarray(row * w * 4, (row + 1) * w * 4), dstOffset)
  }
}

/**
 * Applies a sequence of redaction regions onto a cloned pixel buffer and returns
 * the redacted result without mutating `source`.
 *
 * Regions are processed strictly in order on the evolving buffer, guaranteeing
 * that subsequent blurs/mosaics sample from already-redacted pixels and never
 * revert earlier regions back to the original image.
 */
export function applyRedactionsToImageData(
  source: ImageDataLike,
  regions: readonly RedactionRegion[],
): ImageDataLike {
  const working = cloneImageDataLike(source)
  const canvasSize = { width: working.width, height: working.height }

  for (const region of regions) {
    const clipped = clipRectToCanvas(region, canvasSize)
    if (!clipped) {
      continue
    }

    if (region.mode === 'black') {
      applySolidRect(working, clipped, region.color ?? DEFAULT_SOLID_COLOR)
    } else if (region.mode === 'mosaic') {
      applyMosaicRect(working, clipped, region.strength ?? DEFAULT_MOSAIC_BLOCK_SIZE)
    } else if (region.mode === 'blur') {
      applyBlurRect(working, clipped, region.strength ?? DEFAULT_BLUR_RADIUS)
    }
  }

  return working
}
