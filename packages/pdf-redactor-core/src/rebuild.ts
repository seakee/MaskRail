import { PDFDocument } from 'pdf-lib'
import {
  applyRedactionsToImageData,
  exportCanvasToBlob,
  type RedactionRegion,
} from '@maskrail/image-redactor-core'
import {
  areaToCanvasRegion,
  computeSafeRenderScale,
  filterAreasForPage,
} from './geometry.js'
import {
  LocalPdfError,
  type ExportRedactedPdfOptions,
  type PdfDocumentLike,
  type PdfPageLike,
  type PdfRedactionArea,
  type PdfRenderedPageImage,
  type RenderPdfPageOptions,
} from './types.js'
import { DEFAULT_PDF_LIMITS, validatePdfPageCount } from './validation.js'

const DEFAULT_PREVIEW_SCALE = 1.5
const DEFAULT_EXPORT_SCALE = 2.0

/**
 * Rebuilds a brand-new, blank PDF document from pre-redacted page raster images.
 *
 * Security invariant:
 * - Never loads or copies objects from the original PDF.
 * - Contains zero original text streams, fonts, hidden layers, annotations,
 *   AcroForm fields, JavaScript, bookmarks, or embedded file attachments.
 * - Explicitly clears document Info metadata (`Title`, `Author`, `Subject`,
 *   `Keywords`, `Creator`, `Producer`) and normalizes timestamps to epoch 0
 *   so local system clocks or source metadata are not carried over.
 */
export async function rebuildSafePdfFromImages(
  pages: readonly PdfRenderedPageImage[],
): Promise<Uint8Array> {
  if (pages.length === 0) {
    throw new LocalPdfError('export-failed', 'Cannot rebuild a PDF from zero rendered pages.')
  }

  try {
    const outDoc = await PDFDocument.create()
    outDoc.setTitle('')
    outDoc.setAuthor('')
    outDoc.setSubject('')
    outDoc.setKeywords([])
    outDoc.setCreator('')
    outDoc.setProducer('')
    outDoc.setCreationDate(new Date(0))
    outDoc.setModificationDate(new Date(0))

    for (const pageImg of pages) {
      if (
        !Number.isFinite(pageImg.widthPt) ||
        !Number.isFinite(pageImg.heightPt) ||
        pageImg.widthPt <= 0 ||
        pageImg.heightPt <= 0
      ) {
        throw new LocalPdfError('export-failed', 'Invalid target PDF page dimensions.')
      }
      if (pageImg.bytes.byteLength === 0) {
        throw new LocalPdfError('export-failed', 'Rendered page raster is empty.')
      }

      const embedded =
        pageImg.format === 'image/jpeg'
          ? await outDoc.embedJpg(pageImg.bytes)
          : await outDoc.embedPng(pageImg.bytes)

      const pdfPage = outDoc.addPage([pageImg.widthPt, pageImg.heightPt])
      pdfPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: pageImg.widthPt,
        height: pageImg.heightPt,
      })
    }

    return await outDoc.save({ useObjectStreams: true, addDefaultPage: false })
  } catch (err) {
    if (err instanceof LocalPdfError) {
      throw err
    }
    const detail = err instanceof Error ? err.message : 'Unknown PDF rebuild failure'
    throw new LocalPdfError('export-failed', `Failed to rebuild clean PDF: ${detail}`)
  }
}

/**
 * Renders a single PDF page onto `canvas` and irreversibly overwrites the
 * pixel regions belonging to `pageIndex`.
 *
 * Returns the page's natural point dimensions and the applied render scale.
 */
export async function renderPdfPageToCanvas(
  page: PdfPageLike,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  areas: readonly PdfRedactionArea[],
  options: RenderPdfPageOptions = {},
): Promise<{ widthPt: number; heightPt: number; appliedScale: number }> {
  const baseViewport = page.getViewport({ scale: 1 })
  const widthPt = baseViewport.width
  const heightPt = baseViewport.height
  if (widthPt <= 0 || heightPt <= 0) {
    throw new LocalPdfError('render-failed', 'PDF page has zero dimensions.')
  }

  const maxRenderPixels = options.maxRenderPixels ?? DEFAULT_PDF_LIMITS.maxRenderPixels
  const desiredScale = options.scale ?? DEFAULT_PREVIEW_SCALE
  const appliedScale = computeSafeRenderScale(widthPt, heightPt, desiredScale, maxRenderPixels)
  const viewport = page.getViewport({ scale: appliedScale })

  const targetWidth = Math.max(1, Math.round(viewport.width))
  const targetHeight = Math.max(1, Math.round(viewport.height))
  if (canvas.width !== targetWidth) {
    canvas.width = targetWidth
  }
  if (canvas.height !== targetHeight) {
    canvas.height = targetHeight
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    throw new LocalPdfError('render-failed', '2D canvas rendering context is unavailable.')
  }

  // Paint opaque white background before PDF.js rendering to avoid transparent fringes
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetWidth, targetHeight)

  const renderTask = page.render({
    canvas,
    canvasContext: ctx,
    viewport,
    background: '#ffffff',
  })
  await renderTask.promise

  const pageAreas = filterAreasForPage(areas, pageIndex)
  if (pageAreas.length === 0) {
    return { widthPt, heightPt, appliedScale }
  }

  const pixelRegions: RedactionRegion[] = []
  for (const area of pageAreas) {
    const region = areaToCanvasRegion(
      area,
      { width: targetWidth, height: targetHeight },
      appliedScale,
    )
    if (region) {
      pixelRegions.push(region)
    }
  }

  if (pixelRegions.length > 0) {
    const raw = ctx.getImageData(0, 0, targetWidth, targetHeight)
    const pixelFn = options.applyPixels ?? applyRedactionsToImageData
    const redacted = pixelFn(raw, pixelRegions)
    const output = new ImageData(
      new Uint8ClampedArray(redacted.data),
      redacted.width,
      redacted.height,
    )
    ctx.putImageData(output, 0, 0)
  }

  return { widthPt, heightPt, appliedScale }
}

/**
 * Iterates through every page of `doc`, renders it onto a temporary offscreen
 * `<canvas>` at export DPI, overwrites that page's redacted pixels, encodes
 * the page raster, frees canvas memory immediately, and rebuilds a clean PDF.
 */
export async function exportRedactedPdfDocument(
  doc: PdfDocumentLike,
  areas: readonly PdfRedactionArea[],
  options: ExportRedactedPdfOptions = {},
): Promise<Uint8Array> {
  validatePdfPageCount(doc.numPages)

  const pageFormat = options.pageFormat ?? 'image/png'
  const jpegQuality = options.jpegQuality ?? 0.92
  const exportScale = options.exportScale ?? DEFAULT_EXPORT_SCALE
  const maxRenderPixels = options.maxRenderPixels ?? DEFAULT_PDF_LIMITS.maxRenderPixels

  const renderedPages: PdfRenderedPageImage[] = []
  const workCanvas = document.createElement('canvas')

  try {
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const pageIndex = pageNumber - 1
      const page = await doc.getPage(pageNumber)
      const { widthPt, heightPt } = await renderPdfPageToCanvas(
        page,
        pageIndex,
        workCanvas,
        areas,
        {
          scale: exportScale,
          maxRenderPixels,
          applyPixels: options.applyPixels,
        },
      )

      const blob = await exportCanvasToBlob(workCanvas, {
        format: pageFormat,
        quality: jpegQuality,
      })
      const bytes = new Uint8Array(await blob.arrayBuffer())
      renderedPages.push({ widthPt, heightPt, bytes, format: pageFormat })

      // Release per-page canvas backing store immediately between pages
      workCanvas.width = 1
      workCanvas.height = 1
      options.onProgress?.(pageNumber, doc.numPages)
    }
  } finally {
    workCanvas.width = 0
    workCanvas.height = 0
  }

  return rebuildSafePdfFromImages(renderedPages)
}
