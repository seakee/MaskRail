import type {
  ClientRectLike,
  IntRect,
  Point,
  RedactionRegion,
  Size,
} from '@maskrail/image-redactor-core'
import type { PdfNormalizedRect, PdfRedactionArea } from './types.js'
import { DEFAULT_PDF_LIMITS } from './validation.js'

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  return Math.min(1, Math.max(0, value))
}

/**
 * Normalizes two `[0, 1]` page-space corner points into a clamped
 * top-left normalized rectangle.
 */
export function normalizeNormalizedRect(start: Point, end: Point): PdfNormalizedRect {
  const x1 = clampUnit(start.x)
  const y1 = clampUnit(start.y)
  const x2 = clampUnit(end.x)
  const y2 = clampUnit(end.y)
  const x = Math.min(x1, x2)
  const y = Math.min(y1, y2)
  return {
    x,
    y,
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  }
}

/**
 * Maps a pointer client coordinate inside a CSS-scaled page canvas into
 * resolution-independent normalized `[0, 1]` coordinates.
 */
export function mapClientPointToNormalized(clientPoint: Point, rect: ClientRectLike): Point {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 }
  }
  const relX = (clientPoint.x - rect.left) / rect.width
  const relY = (clientPoint.y - rect.top) / rect.height
  return {
    x: clampUnit(relX),
    y: clampUnit(relY),
  }
}

/**
 * Converts a normalized `[0, 1]` page rectangle into conservative integer pixel
 * bounds on a canvas of `canvasSize`.
 *
 * Outward snapping (`floor` start, `ceil` end) ensures sub-pixel scaling differences
 * between preview and high-DPI export never leave uncovered 1px text slivers.
 */
export function normalizedRectToPixelRect(
  rect: PdfNormalizedRect,
  canvasSize: Size,
): IntRect | null {
  const maxWidth = Math.floor(canvasSize.width)
  const maxHeight = Math.floor(canvasSize.height)
  if (maxWidth <= 0 || maxHeight <= 0) {
    return null
  }
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return null
  }

  const x1 = clampUnit(rect.x)
  const y1 = clampUnit(rect.y)
  const x2 = clampUnit(rect.x + rect.width)
  const y2 = clampUnit(rect.y + rect.height)
  if (x2 <= x1 || y2 <= y1) {
    return null
  }

  const EPS = 1e-9
  const left = Math.max(0, Math.min(maxWidth, Math.floor(x1 * maxWidth + EPS)))
  const top = Math.max(0, Math.min(maxHeight, Math.floor(y1 * maxHeight + EPS)))
  const right = Math.max(0, Math.min(maxWidth, Math.ceil(x2 * maxWidth - EPS)))
  const bottom = Math.max(0, Math.min(maxHeight, Math.ceil(y2 * maxHeight - EPS)))
  const width = right - left
  const height = bottom - top
  if (width <= 0 || height <= 0) {
    return null
  }

  return { x: left, y: top, width, height }
}

/**
 * Returns true if the normalized rectangle spans at least `minPx` pixels
 * in both dimensions at the given canvas size (guards against accidental clicks).
 */
export function isMeaningfulNormalizedRect(
  rect: PdfNormalizedRect,
  canvasSize: Size,
  minPx = 4,
): boolean {
  const pixelRect = normalizedRectToPixelRect(rect, canvasSize)
  if (!pixelRect) {
    return false
  }
  return pixelRect.width >= minPx && pixelRect.height >= minPx
}

/**
 * Converts a page-scoped `PdfRedactionArea` into a canvas pixel `RedactionRegion`
 * scaled for the target raster resolution.
 */
export function areaToCanvasRegion(
  area: PdfRedactionArea,
  canvasSize: Size,
  strengthScale = 1,
): RedactionRegion | null {
  const pixelRect = normalizedRectToPixelRect(area, canvasSize)
  if (!pixelRect) {
    return null
  }

  const scaledStrength =
    typeof area.strength === 'number' && Number.isFinite(area.strength)
      ? Math.max(4, Math.round(area.strength * Math.max(0.5, strengthScale)))
      : undefined

  return {
    id: area.id,
    x: pixelRect.x,
    y: pixelRect.y,
    width: pixelRect.width,
    height: pixelRect.height,
    mode: area.mode,
    strength: scaledStrength,
    color: area.color,
  }
}

/**
 * Returns only the redaction areas belonging to the given zero-based `pageIndex`,
 * guaranteeing strict per-page isolation.
 */
export function filterAreasForPage(
  areas: readonly PdfRedactionArea[],
  pageIndex: number,
): PdfRedactionArea[] {
  if (!Number.isInteger(pageIndex) || pageIndex < 0) {
    return []
  }
  return areas.filter((area) => area.pageIndex === pageIndex)
}

/**
 * Counts how many redaction areas exist on each zero-based page index.
 */
export function countAreasByPage(areas: readonly PdfRedactionArea[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const area of areas) {
    counts.set(area.pageIndex, (counts.get(area.pageIndex) ?? 0) + 1)
  }
  return counts
}

/**
 * Computes a safe canvas render scale so large architectural/poster pages
 * never exceed `maxRenderPixels` and cause browser tab OOM crashes.
 */
export function computeSafeRenderScale(
  widthPt: number,
  heightPt: number,
  desiredScale: number,
  maxRenderPixels = DEFAULT_PDF_LIMITS.maxRenderPixels,
): number {
  const safeDesired = Number.isFinite(desiredScale) && desiredScale > 0 ? desiredScale : 1.5
  if (!Number.isFinite(widthPt) || !Number.isFinite(heightPt) || widthPt <= 0 || heightPt <= 0) {
    return safeDesired
  }
  const basePixels = widthPt * heightPt
  const desiredPixels = basePixels * safeDesired * safeDesired
  if (desiredPixels <= maxRenderPixels) {
    return safeDesired
  }
  const capped = Math.sqrt(maxRenderPixels / basePixels)
  return Math.max(0.25, Math.floor(capped * 100) / 100)
}
