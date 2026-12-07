import type { ClientRectLike, IntRect, Point, Rect, Size } from './types.js'

/**
 * Normalizes a drag gesture from any direction (including right-to-left or
 * bottom-to-top) into a non-negative width/height rectangle.
 */
export function normalizeRect(start: Point, end: Point): Rect {
  const x = Math.min(start.x, end.x)
  const y = Math.min(start.y, end.y)
  const width = Math.abs(end.x - start.x)
  const height = Math.abs(end.y - start.y)
  return { x, y, width, height }
}

/**
 * Maps browser client pointer coordinates onto intrinsic canvas pixel coordinates,
 * accounting for CSS layout scaling and non-square aspect display.
 */
export function mapClientPointToCanvas(
  clientPoint: Point,
  displayRect: ClientRectLike,
  canvasSize: Size,
  options?: { clamp?: boolean },
): Point {
  if (displayRect.width <= 0 || displayRect.height <= 0 || canvasSize.width <= 0 || canvasSize.height <= 0) {
    return { x: 0, y: 0 }
  }

  const scaleX = canvasSize.width / displayRect.width
  const scaleY = canvasSize.height / displayRect.height
  const rawX = (clientPoint.x - displayRect.left) * scaleX
  const rawY = (clientPoint.y - displayRect.top) * scaleY

  if (options?.clamp === false) {
    return { x: rawX, y: rawY }
  }

  return {
    x: Math.min(canvasSize.width, Math.max(0, rawX)),
    y: Math.min(canvasSize.height, Math.max(0, rawY)),
  }
}

/**
 * Clips an arbitrary floating-point rectangle to valid integer pixel bounds
 * inside `[0, canvasSize.width] x [0, canvasSize.height]`.
 *
 * Uses outward rounding (`floor` for top-left, `ceil` for bottom-right) so
 * sub-pixel edges are completely covered rather than partially leaked.
 * Returns `null` if the region lies completely outside the canvas or has
 * zero/negative area.
 */
export function clipRectToCanvas(rect: Rect, canvasSize: Size): IntRect | null {
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    canvasSize.width <= 0 ||
    canvasSize.height <= 0
  ) {
    return null
  }

  const rawLeft = rect.width >= 0 ? rect.x : rect.x + rect.width
  const rawTop = rect.height >= 0 ? rect.y : rect.y + rect.height
  const rawRight = rect.width >= 0 ? rect.x + rect.width : rect.x
  const rawBottom = rect.height >= 0 ? rect.y + rect.height : rect.y

  if (rawRight <= rawLeft || rawBottom <= rawTop) {
    return null
  }

  const maxWidth = Math.floor(canvasSize.width)
  const maxHeight = Math.floor(canvasSize.height)

  const left = Math.max(0, Math.min(maxWidth, Math.floor(rawLeft)))
  const top = Math.max(0, Math.min(maxHeight, Math.floor(rawTop)))
  const right = Math.max(0, Math.min(maxWidth, Math.ceil(rawRight)))
  const bottom = Math.max(0, Math.min(maxHeight, Math.ceil(rawBottom)))

  const width = right - left
  const height = bottom - top

  if (width <= 0 || height <= 0) {
    return null
  }

  return { x: left, y: top, width, height }
}

/**
 * Checks whether a dragged region is large enough to be committed as a real
 * redaction rather than an accidental click.
 */
export function isMeaningfulRect(rect: Rect, minSide = 4): boolean {
  return Math.abs(rect.width) >= minSide && Math.abs(rect.height) >= minSide
}
