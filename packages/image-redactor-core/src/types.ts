export type RedactionMode = 'black' | 'mosaic' | 'blur'

export type ExportFormat = 'image/png' | 'image/webp' | 'image/jpeg'

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface IntRect {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

export interface ClientRectLike {
  left: number
  top: number
  width: number
  height: number
}

export interface RgbaColor {
  r: number
  g: number
  b: number
  a: number
}

export interface RedactionRegion {
  id: string
  x: number
  y: number
  width: number
  height: number
  mode: RedactionMode
  /**
   * Optional mode intensity:
   * - `mosaic`: block size in pixels (default 14, clamped to [4, 64])
   * - `blur`: box-blur radius in pixels per pass (default 12, clamped to [4, 48])
   * - `black`: ignored
   */
  strength?: number
  /**
   * Optional fill color for `black` mode (defaults to opaque obsidian #09090b).
   */
  color?: RgbaColor
}

export interface DraftRegion {
  start: Point
  current: Point
  mode: RedactionMode
  strength?: number
}

export interface ImageDataLike {
  width: number
  height: number
  data: Uint8ClampedArray
}

export interface ExportImageOptions {
  format: ExportFormat
  /**
   * Quality in [0.1, 1.0] for lossy formats (`image/jpeg`, `image/webp`).
   * Ignored for `image/png`. Defaults to 0.92.
   */
  quality?: number
  /**
   * Background hex color used when flattening transparent images into JPEG.
   * Defaults to `#ffffff`.
   */
  jpegBackground?: string
}

export interface ImageValidationLimits {
  maxBytes: number
  maxPixels: number
  allowedMimeTypes: readonly string[]
}

export type ImageValidationErrorCode =
  | 'unsupported-type'
  | 'file-too-large'
  | 'dimensions-too-large'
  | 'decode-failed'
  | 'export-failed'

export class LocalImageError extends Error {
  readonly code: ImageValidationErrorCode

  constructor(code: ImageValidationErrorCode, message: string) {
    super(message)
    this.name = 'LocalImageError'
    this.code = code
  }
}

export interface HistoryState<T> {
  past: readonly T[]
  present: T
  future: readonly T[]
}
