# `@maskrail/pdf-redactor-core`

Local-first PDF visual redaction core for MaskRail. Provides normalized page-space geometry, file/page validation guards, per-page region isolation, and clean raster-based PDF rebuilding via `pdf-lib`.

## Security Model

Rather than placing black rectangles over an existing PDF object tree (which leaves selectable text, annotations, attachments, and metadata intact underneath), `@maskrail/pdf-redactor-core` rebuilds a **fresh, empty PDF** from redacted page rasters:

- **No selectable source text layer**: original fonts, text streams, and hidden layers are never copied to the output PDF.
- **No carried-over metadata or attachments**: `Title`, `Author`, `Subject`, `Keywords`, `Creator`, and `Producer` are cleared, and annotations, forms, JavaScript, bookmarks, and embedded files are excluded.
- **Page-isolated normalized coordinates**: every redaction area stores `pageIndex` plus `[0, 1]` ratios so edits map consistently between preview canvases and high-DPI export rasters, snapped outward (`floor`/`ceil`) to avoid sub-pixel leakage.
- **Renderer-agnostic**: does not bundle `pdfjs-dist`; applications supply any `PdfDocumentLike` / `PdfPageLike` adapter (such as lazily loaded `pdfjs-dist` with a local worker).

## Install

```bash
pnpm add @maskrail/pdf-redactor-core
```

## Security Notice

This package performs **manual visual redaction only**. It does **not** perform automatic OCR or semantic text detection. Always review every exported page before sharing, and prefer solid `black` boxes for high-risk secrets, API keys, and tokens.

## License

`AGPL-3.0-only` — see [LICENSE](./LICENSE).
