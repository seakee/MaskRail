import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import {
  DEFAULT_PDF_LIMITS,
  LocalPdfError,
  areaToCanvasRegion,
  buildSanitizedPdfFilename,
  computeSafeRenderScale,
  countAreasByPage,
  createSyntheticSamplePdfBytes,
  filterAreasForPage,
  hasPdfMagicHeader,
  isMeaningfulNormalizedRect,
  mapClientPointToNormalized,
  normalizeNormalizedRect,
  normalizedRectToPixelRect,
  rebuildSafePdfFromImages,
  validateLocalPdfFile,
  validatePdfBytes,
  validatePdfPageCount,
  type PdfRedactionArea,
} from './index.js'

// Minimal valid 1x1 opaque black PNG (68 bytes) for deterministic raster PDF rebuild tests
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0x60, 0x60, 0x60, 0x00,
  0x00, 0x00, 0x04, 0x00, 0x01, 0x27, 0x34, 0x27, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
])

describe('@maskrail/pdf-redactor-core geometry & coordinate mapping', () => {
  it('maps CSS-scaled client pointer coordinates into clamped [0, 1] page ratios', () => {
    const rect = { left: 120, top: 80, width: 600, height: 800 }
    expect(mapClientPointToNormalized({ x: 270, y: 280 }, rect)).toEqual({ x: 0.25, y: 0.25 })
    expect(mapClientPointToNormalized({ x: 0, y: -50 }, rect)).toEqual({ x: 0, y: 0 })
    expect(mapClientPointToNormalized({ x: 999, y: 1200 }, rect)).toEqual({ x: 1, y: 1 })
  })

  it('normalizes reversed drags and snaps sub-pixel bounds outward across preview and export scales', () => {
    const norm = normalizeNormalizedRect({ x: 0.501, y: 0.402 }, { x: 0.203, y: 0.104 })
    expect(norm.x).toBeCloseTo(0.203, 6)
    expect(norm.y).toBeCloseTo(0.104, 6)
    expect(norm.width).toBeCloseTo(0.298, 6)
    expect(norm.height).toBeCloseTo(0.298, 6)

    // Preview size 1000x1000 -> floor(203)=203, ceil(501)=501 -> width=298
    const previewPx = normalizedRectToPixelRect(norm, { width: 1000, height: 1000 })
    expect(previewPx).toEqual({ x: 203, y: 104, width: 298, height: 298 })

    // High-DPI export size 1500x1500 -> floor(304.5)=304, ceil(751.5)=752 -> width=448;
    // y: floor(156)=156, ceil(603)=603 -> height=447
    const exportPx = normalizedRectToPixelRect(norm, { width: 1500, height: 1500 })
    expect(exportPx).toEqual({ x: 304, y: 156, width: 448, height: 447 })
    expect(isMeaningfulNormalizedRect({ x: 0.1, y: 0.1, width: 0.001, height: 0.001 }, { width: 500, height: 500 })).toBe(
      false,
    )
    expect(isMeaningfulNormalizedRect({ x: 0.1, y: 0.1, width: 0.02, height: 0.02 }, { width: 500, height: 500 })).toBe(
      true,
    )
  })

  it('strictly isolates redaction areas by pageIndex and scales pixel regions cleanly', () => {
    const areas: PdfRedactionArea[] = [
      { id: 'p0-a', pageIndex: 0, x: 0.1, y: 0.2, width: 0.3, height: 0.1, mode: 'black' },
      { id: 'p1-a', pageIndex: 1, x: 0.4, y: 0.5, width: 0.2, height: 0.1, mode: 'mosaic', strength: 12 },
      { id: 'p0-b', pageIndex: 0, x: 0.5, y: 0.6, width: 0.25, height: 0.05, mode: 'blur', strength: 10 },
    ]

    expect(filterAreasForPage(areas, 0).map((a) => a.id)).toEqual(['p0-a', 'p0-b'])
    expect(filterAreasForPage(areas, 1).map((a) => a.id)).toEqual(['p1-a'])
    expect(filterAreasForPage(areas, 2)).toEqual([])

    const counts = countAreasByPage(areas)
    expect(counts.get(0)).toBe(2)
    expect(counts.get(1)).toBe(1)
    expect(counts.get(2)).toBeUndefined()

    const scaledRegion = areaToCanvasRegion(areas[1], { width: 1000, height: 1000 }, 2)
    expect(scaledRegion).toEqual({
      id: 'p1-a',
      x: 400,
      y: 500,
      width: 200,
      height: 100,
      mode: 'mosaic',
      strength: 24,
      color: undefined,
    })
  })

  it('caps render scale safely for oversized pages to avoid browser memory exhaustion', () => {
    // Standard A4 (595x842 pt) at 2.0x = ~2.0M px -> uncapped
    expect(computeSafeRenderScale(595, 842, 2.0, 16_000_000)).toBe(2.0)
    // Huge architectural poster (4000x4000 pt) at 2.0x = 64M px -> capped to 1.0x
    expect(computeSafeRenderScale(4000, 4000, 2.0, 16_000_000)).toBe(1.0)
  })
})

describe('@maskrail/pdf-redactor-core validation & filename sanitization', () => {
  it('validates PDF magic bytes, file limits, and page count guards', () => {
    const validHeader = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj')
    const invalidHeader = new TextEncoder().encode('<html>not a pdf</html>')

    expect(hasPdfMagicHeader(validHeader)).toBe(true)
    expect(hasPdfMagicHeader(invalidHeader)).toBe(false)

    expect(() => validateLocalPdfFile({ name: 'report.pdf', type: 'application/pdf', size: 1024 })).not.toThrow()
    expect(() => validateLocalPdfFile({ name: 'photo.png', type: 'image/png', size: 1024 })).toThrow(LocalPdfError)
    expect(() =>
      validateLocalPdfFile({ name: 'huge.pdf', type: 'application/pdf', size: DEFAULT_PDF_LIMITS.maxBytes + 1 }),
    ).toThrow(/limit/i)

    expect(() => validatePdfBytes(invalidHeader)).toThrow(LocalPdfError)
    expect(() => validatePdfPageCount(0)).toThrow(LocalPdfError)
    expect(() => validatePdfPageCount(DEFAULT_PDF_LIMITS.maxPages + 1)).toThrow(/page/i)
    expect(() => validatePdfPageCount(12)).not.toThrow()
  })

  it('builds safe sanitized PDF filenames', () => {
    expect(buildSanitizedPdfFilename('incident report 2026.pdf')).toBe('incident-report-2026.redacted.pdf')
    expect(buildSanitizedPdfFilename('already.redacted.pdf')).toBe('already.redacted.pdf')
    expect(buildSanitizedPdfFilename('C:\\secret\\客户合同.pdf')).toBe('客户合同.redacted.pdf')
    expect(buildSanitizedPdfFilename('   ')).toBe('document.redacted.pdf')
  })
})

describe('@maskrail/pdf-redactor-core clean raster rebuild security invariant', () => {
  function decodeHexPdfStrings(streamText: string): string {
    return streamText.replace(/<([0-9A-Fa-f]{2,})>/g, (match, hex: string) => {
      if (hex.length % 2 !== 0) return match
      let out = ''
      for (let i = 0; i < hex.length; i += 2) {
        out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16))
      }
      return out
    })
  }

  function extractAllDecodedStreams(doc: PDFDocument): string {
    const chunks: string[] = []
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream) {
        const raw = obj.getContents()
        let text: string
        try {
          text = new TextDecoder('latin1').decode(inflateSync(raw))
        } catch {
          text = new TextDecoder('latin1').decode(raw)
        }
        chunks.push(text)
        chunks.push(decodeHexPdfStrings(text))
      }
    }
    return chunks.join('\n')
  }

  it('synthetic sample contains real selectable text & metadata, while rebuilt PDF strips all text layers and metadata', async () => {
    const sampleBytes = await createSyntheticSamplePdfBytes()
    expect(hasPdfMagicHeader(sampleBytes)).toBe(true)

    // Verify source sample actually carries metadata, Font dicts, and selectable text streams before rebuilding
    const sourceDoc = await PDFDocument.load(sampleBytes, { updateMetadata: false })
    expect(sourceDoc.getPageCount()).toBe(2)
    expect(sourceDoc.getAuthor()).toContain('oncall.alice@internal.example')
    expect(sourceDoc.getTitle()).toContain('Incident Report')
    expect(sourceDoc.getPages()[0].node.Resources()?.get(PDFName.of('Font'))).toBeDefined()
    const sourceDecoded = extractAllDecodedStreams(sourceDoc)
    expect(sourceDecoded).toContain('Tj')
    expect(sourceDecoded).toContain('mr-demo-syntheticKey9876543210')
    expect(sourceDecoded).toContain('SyntheticPass99')
    // Rebuild a fresh PDF from 2 clean page rasters (matching the 2 source pages)
    const rebuiltBytes = await rebuildSafePdfFromImages([
      { widthPt: 595.28, heightPt: 841.89, bytes: TINY_PNG_BYTES, format: 'image/png' },
      { widthPt: 595.28, heightPt: 841.89, bytes: TINY_PNG_BYTES, format: 'image/png' },
    ])

    expect(hasPdfMagicHeader(rebuiltBytes)).toBe(true)

    // Inspect rebuilt PDF object tree, decoded streams & raw bytes: zero source text, zero fonts, empty metadata
    const rebuiltDoc = await PDFDocument.load(rebuiltBytes, { updateMetadata: false })
    expect(rebuiltDoc.getPageCount()).toBe(2)
    expect(rebuiltDoc.getTitle()).toBe('')
    expect(rebuiltDoc.getAuthor()).toBe('')
    expect(rebuiltDoc.getSubject()).toBe('')
    expect(rebuiltDoc.getCreator()).toBe('')
    expect(rebuiltDoc.getProducer()).toBe('')

    for (const page of rebuiltDoc.getPages()) {
      const resources = page.node.Resources()
      const fontDict = resources?.get(PDFName.of('Font'))
      if (fontDict instanceof PDFDict) {
        expect(fontDict.entries().length).toBe(0)
      } else {
        expect(fontDict).toBeUndefined()
      }
      const xObjectDict = resources?.get(PDFName.of('XObject'))
      expect(xObjectDict).toBeDefined()
    }

    const rebuiltDecoded =
      extractAllDecodedStreams(rebuiltDoc) + '\n' + new TextDecoder('latin1').decode(rebuiltBytes)
    expect(rebuiltDecoded).not.toContain(' Tj')
    expect(rebuiltDecoded).not.toContain('mr-demo-syntheticKey9876543210')
    expect(rebuiltDecoded).not.toContain('oncall.alice@internal.example')
    expect(rebuiltDecoded).not.toContain('SyntheticPass99')
    expect(rebuiltDecoded).not.toContain('Incident Report')
  })
})
