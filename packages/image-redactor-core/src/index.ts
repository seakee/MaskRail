export type {
  ClientRectLike,
  DraftRegion,
  ExportFormat,
  ExportImageOptions,
  HistoryState,
  ImageDataLike,
  ImageValidationErrorCode,
  ImageValidationLimits,
  IntRect,
  Point,
  Rect,
  RedactionMode,
  RedactionRegion,
  RgbaColor,
  Size,
} from './types.js'

export { LocalImageError } from './types.js'

export { clipRectToCanvas, isMeaningfulRect, mapClientPointToCanvas, normalizeRect } from './geometry.js'

export {
  DEFAULT_BLUR_RADIUS,
  DEFAULT_MOSAIC_BLOCK_SIZE,
  DEFAULT_SOLID_COLOR,
  applyBlurRect,
  applyMosaicRect,
  applyRedactionsToImageData,
  applySolidRect,
  cloneImageDataLike,
} from './pixels.js'

export {
  DEFAULT_HISTORY_LIMIT,
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
} from './history.js'

export {
  DEFAULT_IMAGE_LIMITS,
  buildSanitizedFilename,
  decodeLocalImageFile,
  exportCanvasToBlob,
  renderRedactedCanvas,
  validateImageDimensions,
  validateLocalImageFile,
  type CanvasImageSourceLike,
  type FileLike,
} from './canvas.js'
