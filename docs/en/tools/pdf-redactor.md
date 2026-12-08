# PDF Redactor

MaskRail PDF Redactor lets you manually black out sensitive regions across PDF pages locally in your browser and rebuild a clean PDF that strips the original text layer and document metadata.

All PDF parsing, page rendering, pixel overwriting, and output rebuilding happen strictly inside your browser tab. No document bytes are ever uploaded.

## What It Supports

- **Local import**: select a file, drag and drop a local `.pdf`, or load the built-in 2-page synthetic incident report generated in browser memory.
- **Format & memory guards**: accepts unencrypted `.pdf` files verified by the `%PDF-` header, up to `30 MiB` and `40 pages` per file. Single-page export rasters are automatically capped at `16 megapixels` to prevent browser tab OOM on oversized drawings.
- **Page-isolated manual black boxes**: flip between pages and drag solid black boxes over sensitive areas. Coordinates are stored as page-normalized `[0, 1]` ratios so boxes drawn on page 1 never bleed onto page 2 and stay aligned between preview and high-DPI export.
- **Undo & redo**: toolbar buttons plus `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z`, along with per-page box removal in the sidebar.
- **Clean raster PDF rebuild**: exporting never places black overlays on top of the original PDF object tree; instead, each page is rasterized, overwritten at the pixel level, and written into a brand-new blank PDF.

## Why Page-by-Page Raster Rebuild

Drawing black rectangles over an existing PDF leaves the underlying text stream selectable and searchable, and preserves incremental revision history, hidden layers, annotations, form fields, embedded JavaScript, attachments, and `Author` / `Title` / XMP metadata.

MaskRail avoids this by rebuilding from scratch:

1. Renders each page onto an offscreen `<canvas>` using locally bundled `pdfjs-dist` and a local static worker (zero CDN requests);
2. Overwrites all redaction areas for that page onto the pixel buffer using conservative outward snapping (`floor` / `ceil`) so sub-pixel edges cannot leak;
3. Calls `PDFDocument.create()` via `pdf-lib` to construct an empty PDF, embeds each redacted raster page at the original physical point dimensions, and clears `Title`, `Author`, `Subject`, `Keywords`, `Creator`, and `Producer` metadata.

The exported PDF guarantees:

- **No source text layer**: zero font dictionaries or text drawing operators remain; text cannot be selected or copied.
- **No carried-over objects**: original annotations, forms, hidden layers, bookmarks, scripts, and embedded files are excluded.
- **No carried-over metadata**: source titles, author emails, producer strings, and local timestamps are stripped.

## Security Boundaries & Manual Review

- **Manual visual redaction only**: the open-source PDF Redactor does **not** perform automatic OCR, regex text search, or semantic detection. **Always review every exported page manually** before sharing.
- **Non-searchable output**: because the original text layer is intentionally removed, exported PDFs consist of page images only—they are not searchable with `Ctrl+F` and may be larger than pure-text source PDFs.
- **Open-source MVP limits**: the following are intentionally **outside** the open-source MVP:
  - Password-protected / encrypted PDFs (unlock locally before importing)
  - Documents exceeding `30 MiB` or `40 pages`
  - Automatic OCR, batch processing queues, and enterprise audit trails

## Public npm Core Package

Normalized page coordinates, file/page validation guards, per-page isolation, and blank PDF raster rebuilding live in `@maskrail/pdf-redactor-core` (`AGPL-3.0-only`):

```bash
pnpm add @maskrail/pdf-redactor-core
```

Quick example:

```ts
import {
  exportRedactedPdfDocument,
  type PdfDocumentLike,
  type PdfRedactionArea,
} from '@maskrail/pdf-redactor-core'

const areas: PdfRedactionArea[] = [
  { id: 'p1-secret', pageIndex: 0, x: 0.28, y: 0.34, width: 0.48, height: 0.04, mode: 'black' },
]

const cleanPdfBytes = await exportRedactedPdfDocument(pdfDoc as PdfDocumentLike, areas, {
  exportScale: 2.0,
  pageFormat: 'image/png',
})
```

The core package does not bundle `pdfjs-dist`; applications supply a `PdfDocumentLike` adapter backed by a locally bundled PDF.js worker.

## Related Docs

- [Capabilities](../product/capabilities.md)
- [Image Redactor](./image-redactor.md)
- [Privacy model](../product/privacy-model.md)
- [How local processing works](../product/how-local-processing-works.md)
- [Project structure](../development/project-structure.md)
