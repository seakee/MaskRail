# `@maskrail/image-redactor-core`

Local-first, zero-dependency pixel and HTML Canvas redaction core for MaskRail.

## Features

- **Pure pixel redaction** (`Uint8ClampedArray`) with no reliance on inconsistent `ctx.filter` rendering:
  - `black` — irreversible solid fill (recommended for credentials, keys, and tokens)
  - `mosaic` — deterministic block-averaged pixelation including partial edge blocks
  - `blur` — 3-pass sliding-window box blur strictly clamped inside the redacted region (no edge feathering bleed)
- **Sequential compositing invariant**: later regions always sample from the already-redacted working buffer so subsequent blurs or mosaics never restore pixels covered by earlier regions.
- **Responsive coordinate mapping**: maps CSS-scaled / high-DPI pointer coordinates onto intrinsic canvas pixel coordinates and snaps sub-pixel bounds outward (`floor` / `ceil`) so edges are fully covered.
- **Metadata-stripped export**: re-encodes from a clean `<canvas>` via `toBlob` (`image/png`, `image/webp`, `image/jpeg`), stripping EXIF GPS tags, device metadata, and unredacted embedded EXIF thumbnails.
- **Immutable history helpers** for undo / redo stacks.

## Install

```bash
pnpm add @maskrail/image-redactor-core
```

## Quick Example

```ts
import {
  applyRedactionsToImageData,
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

## Security Notice

This package performs manual visual redaction only. It does **not** perform OCR or automatic sensitive-region detection. Always review exported images manually before sharing, and prefer `black` solid boxes for high-risk secrets and tokens.

## License

`AGPL-3.0-only` — see [LICENSE](./LICENSE).
