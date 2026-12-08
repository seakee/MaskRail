export type {
  ExportRedactedPdfOptions,
  PdfDocumentLike,
  PdfDraftArea,
  PdfExportPageFormat,
  PdfFileLike,
  PdfNormalizedRect,
  PdfPageDimensions,
  PdfPageLike,
  PdfRedactionArea,
  PdfRenderTaskLike,
  PdfRenderedPageImage,
  PdfValidationErrorCode,
  PdfValidationLimits,
  PdfViewportLike,
  PixelRedactionHook,
  RenderPdfPageOptions,
} from './types.js'

export { LocalPdfError } from './types.js'

export {
  areaToCanvasRegion,
  clampUnit,
  computeSafeRenderScale,
  countAreasByPage,
  filterAreasForPage,
  isMeaningfulNormalizedRect,
  mapClientPointToNormalized,
  normalizeNormalizedRect,
  normalizedRectToPixelRect,
} from './geometry.js'

export {
  DEFAULT_PDF_LIMITS,
  buildSanitizedPdfFilename,
  hasPdfMagicHeader,
  validateLocalPdfFile,
  validatePdfBytes,
  validatePdfPageCount,
} from './validation.js'

export {
  exportRedactedPdfDocument,
  rebuildSafePdfFromImages,
  renderPdfPageToCanvas,
} from './rebuild.js'

export { createSyntheticSamplePdfBytes } from './sample.js'
