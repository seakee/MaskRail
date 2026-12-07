# Image Redactor

MaskRail Image Redactor lets you manually redact sensitive regions in screenshots, terminal captures, or troubleshooting photos locally in your browser before sharing.

Decoding, pixel redaction, and re-encoded export all run strictly in your current browser tab memory with zero image uploads.

## Capabilities

- **Local import**: select a file, drag and drop, paste a screenshot directly with `Ctrl+V` / `Cmd+V`, or load a locally synthesized troubleshooting sample canvas.
- **Supported formats and safety limits**: `PNG`, `JPEG`, and `WebP` up to `25 MiB` and `40 megapixels` to protect browser memory against decompression bombs.
- **Manual bounding boxes**: drag in any direction with mouse, stylus, or touch; coordinates map accurately across CSS-scaled and high-DPI displays.
- **Three irreversible pixel redaction modes**:
  - **Black box (default & recommended)**: overwrites every pixel inside the region with an opaque solid fill so no underlying signal remains.
  - **Mosaic**: averages pixels into deterministic grid blocks strictly inside the region (including partial edge blocks) without sampling outside pixels.
  - **Blur**: runs a 3-pass sliding-window box blur strictly clamped inside the region, avoiding inconsistent `ctx.filter` behavior and feathered edge bleed.
- **Undo / redo**: toolbar controls plus `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z`, along with per-region removal from the region list.
- **Clean re-encoding & metadata stripping**: export as `PNG`, `WebP`, or `JPEG`, or copy a clean `PNG` to the clipboard. Re-encoding from a clean `<canvas>` strips EXIF metadata, GPS coordinates, device tags, and unredacted embedded EXIF preview thumbnails.

## Security Model & Manual Review

- **No OCR or automatic detection**: MaskRail's open-source Image Redactor does **not** detect text, keys, faces, or secrets automatically and makes zero remote API calls. Always review the entire exported image manually before sharing.
- **Prefer solid black boxes for high-risk secrets**: for API keys, private keys, passwords, cookies, emails, or identity numbers, always prefer **Black box** mode. Low-radius blur or fine-grained mosaic can be partially reversible under known-font conditions.
- **Sequential compositing invariant**: later blur or mosaic regions always sample from the already-redacted working pixel buffer and never revert earlier black boxes back to the original image.

## Current Limits

The following capabilities are **not** included in the current open-source MVP:

- OCR text recognition or automatic sensitive-area detection
- Batch multi-image processing queues
- Cloud uploads, remote storage, or team review workflows

## Public npm Core Package

The zero-dependency coordinate mapping, pixel redaction, history stack, and clean export helpers are published under `@maskrail/image-redactor-core` (`AGPL-3.0-only`):

```bash
pnpm add @maskrail/image-redactor-core
```

Basic usage:

```ts
import {
  exportCanvasToBlob,
  renderRedactedCanvas,
  type RedactionRegion,
} from '@maskrail/image-redactor-core'

const regions: RedactionRegion[] = [
  { id: 'r1', x: 24, y: 40, width: 220, height: 32, mode: 'black' },
  { id: 'r2', x: 24, y: 92, width: 180, height: 28, mode: 'mosaic', strength: 14 },
]

renderRedactedCanvas(canvas, loadedImage, regions)
const blob = await exportCanvasToBlob(canvas, { format: 'image/png' })
```

## Related Docs

- [Capabilities](../product/capabilities.md)
- [Privacy model](../product/privacy-model.md)
- [How local processing works](../product/how-local-processing-works.md)
- [Project structure](../development/project-structure.md)
