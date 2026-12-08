import type { ImageDataLike, RedactionMode, RedactionRegion, RgbaColor } from '@maskrail/image-redactor-core'

export interface PdfNormalizedRect {
  /** Normalized left offset in [0, 1] relative to the rendered page viewport. */
  x: number
  /** Normalized top offset in [0, 1] relative to the rendered page viewport. */
  y: number
  /** Normalized width in [0, 1]. */
  width: number
  /** Normalized height in [0, 1]. */
  height: number
}

export interface PdfRedactionArea extends PdfNormalizedRect {
  id: string
  /** Zero-based page index; regions are strictly isolated per page. */
  pageIndex: number
  mode: RedactionMode
  /** Mosaic block size (px at 1x) or blur radius (px at 1x). */
  strength?: number
  /** Solid fill color for `black` mode. */
  color?: RgbaColor
}

export interface PdfDraftArea {
  pageIndex: number
  startX: number
  startY: number
  currentX: number
  currentY: number
}

export interface PdfPageDimensions {
  pageIndex: number
  widthPt: number
  heightPt: number
}

export interface PdfViewportLike {
  width: number
  height: number
}

export interface PdfRenderTaskLike {
  promise: Promise<void>
  cancel?: () => void
}

export interface PdfPageLike {
  getViewport(params: { scale: number }): PdfViewportLike
  render(params: {
    canvas: HTMLCanvasElement
    canvasContext: CanvasRenderingContext2D
    viewport: PdfViewportLike
    background?: string
  }): PdfRenderTaskLike
}

export interface PdfDocumentLike {
  numPages: number
  /** 1-based page number matching PDF.js `PDFDocumentProxy.getPage(pageNumber)`. */
  getPage(pageNumber: number): Promise<PdfPageLike>
  destroy?: () => Promise<void> | void
}

export interface PdfFileLike {
  name: string
  type: string
  size: number
}

export interface PdfValidationLimits {
  maxBytes: number
  maxPages: number
  maxRenderPixels: number
}

export type PdfValidationErrorCode =
  | 'unsupported-type'
  | 'invalid-header'
  | 'file-too-large'
  | 'too-many-pages'
  | 'encrypted-pdf'
  | 'decode-failed'
  | 'render-failed'
  | 'export-failed'

export class LocalPdfError extends Error {
  readonly code: PdfValidationErrorCode

  constructor(code: PdfValidationErrorCode, message: string) {
    super(message)
    this.name = 'LocalPdfError'
    this.code = code
  }
}

export type PdfExportPageFormat = 'image/png' | 'image/jpeg'

export interface PdfRenderedPageImage {
  /** Target PDF page width in typographic points (72 pt = 1 inch). */
  widthPt: number
  /** Target PDF page height in typographic points (72 pt = 1 inch). */
  heightPt: number
  /** Encoded PNG or JPEG bytes of the redacted page raster. */
  bytes: Uint8Array
  format: PdfExportPageFormat
}

export type PixelRedactionHook = (
  source: ImageDataLike,
  regions: readonly RedactionRegion[],
) => ImageDataLike

export interface RenderPdfPageOptions {
  /** Desired render scale relative to 72 DPI PDF points (default 1.5). */
  scale?: number
  /** Max pixel count guard for a single page canvas (default 16,000,000). */
  maxRenderPixels?: number
  /** Optional custom pixel redaction pipeline (defaults to `@maskrail/image-redactor-core`). */
  applyPixels?: PixelRedactionHook
}

export interface ExportRedactedPdfOptions {
  /** Raster scale relative to 72 DPI points when rebuilding output pages (default 2.0). */
  exportScale?: number
  /** Page raster format embedded into the rebuilt PDF (default 'image/png'). */
  pageFormat?: PdfExportPageFormat
  /** JPEG quality (0..1) when `pageFormat` is `'image/jpeg'` (default 0.92). */
  jpegQuality?: number
  /** Max pixel count guard per page to avoid browser OOM (default 16,000,000). */
  maxRenderPixels?: number
  /** Optional custom pixel redaction pipeline (defaults to `@maskrail/image-redactor-core`). */
  applyPixels?: PixelRedactionHook
  /** Progress callback fired after each page is rendered and encoded. */
  onProgress?: (completedPages: number, totalPages: number) => void
}
