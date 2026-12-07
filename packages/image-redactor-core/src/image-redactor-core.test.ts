import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SOLID_COLOR,
  LocalImageError,
  applyRedactionsToImageData,
  buildSanitizedFilename,
  canRedo,
  canUndo,
  clipRectToCanvas,
  createHistory,
  isMeaningfulRect,
  mapClientPointToCanvas,
  normalizeRect,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
  validateImageDimensions,
  validateLocalImageFile,
  type ImageDataLike,
  type RedactionRegion,
} from './index'

function createPatternImage(width: number, height: number): ImageDataLike {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      data[idx] = (x * 17 + y * 5) % 256
      data[idx + 1] = (x * 7 + y * 23) % 256
      data[idx + 2] = ((x + y) * 19) % 256
      data[idx + 3] = 255
    }
  }
  return { width, height, data }
}

function createSolidImage(width: number, height: number, r: number, g: number, b: number, a = 255): ImageDataLike {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = a
  }
  return { width, height, data }
}

function pixelAt(img: ImageDataLike, x: number, y: number): [number, number, number, number] {
  const idx = (y * img.width + x) * 4
  return [img.data[idx], img.data[idx + 1], img.data[idx + 2], img.data[idx + 3]]
}

describe('geometry helpers', () => {
  it('normalizes drag gestures from any direction', () => {
    expect(normalizeRect({ x: 80, y: 60 }, { x: 20, y: 10 })).toEqual({
      x: 20,
      y: 10,
      width: 60,
      height: 50,
    })
  })

  it('maps CSS-scaled client coordinates onto intrinsic canvas coordinates', () => {
    const mapped = mapClientPointToCanvas(
      { x: 150, y: 75 },
      { left: 50, top: 25, width: 200, height: 100 },
      { width: 800, height: 400 },
    )
    expect(mapped).toEqual({ x: 400, y: 200 })

    const clamped = mapClientPointToCanvas(
      { x: 999, y: -50 },
      { left: 0, top: 0, width: 200, height: 100 },
      { width: 800, height: 400 },
    )
    expect(clamped).toEqual({ x: 800, y: 0 })
  })

  it('ignores regions completely outside the canvas or with zero area', () => {
    expect(clipRectToCanvas({ x: -50, y: -50, width: 40, height: 40 }, { width: 100, height: 100 })).toBeNull()
    expect(clipRectToCanvas({ x: 100, y: 10, width: 20, height: 20 }, { width: 100, height: 100 })).toBeNull()
    expect(clipRectToCanvas({ x: 10, y: 10, width: 0, height: 20 }, { width: 100, height: 100 })).toBeNull()
  })

  it('clips partially out-of-bounds rects and rounds sub-pixel edges outward', () => {
    expect(clipRectToCanvas({ x: -10.5, y: 4.3, width: 30.8, height: 15.2 }, { width: 100, height: 100 })).toEqual({
      x: 0,
      y: 4,
      width: 21,
      height: 16,
    })

    expect(clipRectToCanvas({ x: 85.2, y: 90.7, width: 40, height: 20 }, { width: 100, height: 100 })).toEqual({
      x: 85,
      y: 90,
      width: 15,
      height: 10,
    })
  })

  it('detects meaningful drag rectangles', () => {
    expect(isMeaningfulRect({ x: 0, y: 0, width: 2, height: 10 })).toBe(false)
    expect(isMeaningfulRect({ x: 0, y: 0, width: 6, height: 6 })).toBe(true)
  })
})

describe('pixel redaction engine', () => {
  it('overwrites solid black regions irreversibly without mutating source or outside pixels', () => {
    const source = createPatternImage(20, 20)
    const beforeOutside = pixelAt(source, 0, 0)
    const regions: RedactionRegion[] = [{ id: 'r1', x: 5, y: 5, width: 6, height: 4, mode: 'black' }]

    const result = applyRedactionsToImageData(source, regions)

    // Source buffer remains untouched
    expect(pixelAt(source, 6, 6)).not.toEqual([
      DEFAULT_SOLID_COLOR.r,
      DEFAULT_SOLID_COLOR.g,
      DEFAULT_SOLID_COLOR.b,
      DEFAULT_SOLID_COLOR.a,
    ])
    // Target region is filled completely with solid black
    for (let y = 5; y < 9; y++) {
      for (let x = 5; x < 11; x++) {
        expect(pixelAt(result, x, y)).toEqual([
          DEFAULT_SOLID_COLOR.r,
          DEFAULT_SOLID_COLOR.g,
          DEFAULT_SOLID_COLOR.b,
          DEFAULT_SOLID_COLOR.a,
        ])
      }
    }
    // Pixels outside the region are unchanged
    expect(pixelAt(result, 0, 0)).toEqual(beforeOutside)
    expect(pixelAt(result, 4, 5)).toEqual(pixelAt(source, 4, 5))
    expect(pixelAt(result, 11, 5)).toEqual(pixelAt(source, 11, 5))
  })

  it('applies deterministic block mosaic including partial edge blocks without outside bleed', () => {
    const source = createSolidImage(20, 20, 250, 0, 0, 255)
    // Paint a checkerboard inside [4..14, 4..14] (10x10 region with block size 6 -> includes 4px partial edge blocks)
    for (let y = 4; y < 14; y++) {
      for (let x = 4; x < 14; x++) {
        const idx = (y * source.width + x) * 4
        const bright = (x + y) % 2 === 0
        source.data[idx] = bright ? 200 : 40
        source.data[idx + 1] = bright ? 200 : 40
        source.data[idx + 2] = bright ? 200 : 40
      }
    }

    const result = applyRedactionsToImageData(source, [
      { id: 'm1', x: 4, y: 4, width: 10, height: 10, mode: 'mosaic', strength: 6 },
    ])

    // Every pixel inside the first 6x6 block must be uniform average 120
    for (let y = 4; y < 10; y++) {
      for (let x = 4; x < 10; x++) {
        expect(pixelAt(result, x, y)).toEqual([120, 120, 120, 255])
      }
    }
    // Partial right/bottom edge block (4x4) must also average strictly inside the region (no red 250 bleed)
    expect(pixelAt(result, 13, 13)).toEqual([120, 120, 120, 255])
    // Surrounding red pixels remain untouched
    expect(pixelAt(result, 3, 4)).toEqual([250, 0, 0, 255])
    expect(pixelAt(result, 14, 13)).toEqual([250, 0, 0, 255])
  })

  it('applies 3-pass box blur strictly clamped within the region with zero outside-pixel bleed', () => {
    // Bright red background surrounding a uniform green box [8..24, 8..24]
    const source = createSolidImage(32, 32, 255, 0, 0, 255)
    for (let y = 8; y < 24; y++) {
      for (let x = 8; x < 24; x++) {
        const idx = (y * source.width + x) * 4
        source.data[idx] = 0
        source.data[idx + 1] = 200
        source.data[idx + 2] = 0
      }
    }

    const uniformBlur = applyRedactionsToImageData(source, [
      { id: 'b-uniform', x: 8, y: 8, width: 16, height: 16, mode: 'blur', strength: 10 },
    ])
    // Uniform inner region must stay exact green with 0 red bleed and alpha 255
    expect(pixelAt(uniformBlur, 8, 8)).toEqual([0, 200, 0, 255])
    expect(pixelAt(uniformBlur, 23, 23)).toEqual([0, 200, 0, 255])

    // High-contrast vertical stripe inside [8..24, 8..24] must be smoothly blurred
    const striped = createSolidImage(32, 32, 255, 0, 0, 255)
    for (let y = 8; y < 24; y++) {
      for (let x = 8; x < 24; x++) {
        const idx = (y * striped.width + x) * 4
        const v = x < 16 ? 0 : 240
        striped.data[idx] = v
        striped.data[idx + 1] = v
        striped.data[idx + 2] = v
      }
    }
    const blurred = applyRedactionsToImageData(striped, [
      { id: 'b-stripe', x: 8, y: 8, width: 16, height: 16, mode: 'blur', strength: 8 },
    ])
    // Center boundary should blend between 0 and 240
    const center = pixelAt(blurred, 16, 16)
    expect(center[0]).toBeGreaterThan(60)
    expect(center[0]).toBeLessThan(180)
    // Outside red pixels remain untouched
    expect(pixelAt(blurred, 7, 16)).toEqual([255, 0, 0, 255])
  })

  it('samples subsequent blur regions from the current redacted buffer rather than restoring the original image', () => {
    // Original image is bright white (255,255,255)
    const source = createSolidImage(30, 30, 255, 255, 255, 255)
    const regions: RedactionRegion[] = [
      // First, cover [4..26, 4..26] with pure black (0,0,0)
      { id: 'step-1', x: 4, y: 4, width: 22, height: 22, mode: 'black', color: { r: 0, g: 0, b: 0, a: 255 } },
      // Second, blur an inner region [8..22, 8..22] fully inside the prior black box
      { id: 'step-2', x: 8, y: 8, width: 14, height: 14, mode: 'blur', strength: 8 },
    ]

    const result = applyRedactionsToImageData(source, regions)

    // Because blur samples from the already-blackened buffer, pixels inside [8..22] MUST stay black (0), never white (255)
    expect(pixelAt(result, 12, 12)).toEqual([0, 0, 0, 255])
    expect(pixelAt(result, 8, 8)).toEqual([0, 0, 0, 255])
    expect(pixelAt(result, 21, 21)).toEqual([0, 0, 0, 255])
  })

  it('ignores out-of-bounds regions cleanly while applying valid ones', () => {
    const source = createSolidImage(16, 16, 100, 100, 100, 255)
    const result = applyRedactionsToImageData(source, [
      { id: 'oob', x: 100, y: 100, width: 20, height: 20, mode: 'black' },
      { id: 'valid', x: 2, y: 2, width: 4, height: 4, mode: 'black' },
    ])
    expect(pixelAt(result, 3, 3)).toEqual([
      DEFAULT_SOLID_COLOR.r,
      DEFAULT_SOLID_COLOR.g,
      DEFAULT_SOLID_COLOR.b,
      DEFAULT_SOLID_COLOR.a,
    ])
    expect(pixelAt(result, 0, 0)).toEqual([100, 100, 100, 255])
  })
})

describe('history stack & validation helpers', () => {
  it('supports push, undo, redo, branch pruning, and reset', () => {
    let h = createHistory<string[]>([])
    expect(canUndo(h)).toBe(false)
    expect(canRedo(h)).toBe(false)

    h = pushHistory(h, ['r1'])
    h = pushHistory(h, ['r1', 'r2'])
    expect(canUndo(h)).toBe(true)
    expect(h.present).toEqual(['r1', 'r2'])

    h = undoHistory(h)
    expect(h.present).toEqual(['r1'])
    expect(canRedo(h)).toBe(true)

    h = redoHistory(h)
    expect(h.present).toEqual(['r1', 'r2'])
    expect(canRedo(h)).toBe(false)

    h = undoHistory(h)
    h = pushHistory(h, ['r1', 'r3'])
    expect(canRedo(h)).toBe(false)
    expect(h.present).toEqual(['r1', 'r3'])

    h = resetHistory([])
    expect(h.present).toEqual([])
    expect(canUndo(h)).toBe(false)
  })

  it('validates image MIME type, byte size, and pixel dimensions', () => {
    expect(() => validateLocalImageFile({ name: 'ok.png', type: 'image/png', size: 1024 })).not.toThrow()
    expect(() => validateLocalImageFile({ name: 'bad.svg', type: 'image/svg+xml', size: 512 })).toThrowError(
      LocalImageError,
    )
    expect(() =>
      validateLocalImageFile({ name: 'huge.png', type: 'image/png', size: 30 * 1024 * 1024 }),
    ).toThrowError(LocalImageError)
    expect(() => validateImageDimensions(10_000, 5_000)).toThrowError(LocalImageError)
  })

  it('builds safe sanitized export filenames', () => {
    expect(buildSanitizedFilename('prod screenshot (1).PNG', 'image/png')).toBe('prod-screenshot-1.redacted.png')
    expect(buildSanitizedFilename('console.redacted.jpg', 'image/webp')).toBe('console.redacted.webp')
    expect(buildSanitizedFilename('截图 2026.png', 'image/jpeg')).toBe('截图-2026.redacted.jpg')
    expect(buildSanitizedFilename('   ', 'image/png')).toBe('image.redacted.png')
  })
})
