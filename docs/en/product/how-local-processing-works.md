# How Local Processing Works

MaskRail provides local-first browser and file-path tools designed to keep raw sensitive content strictly within the user's local environment.

## Text

Log Sanitizer scans text in memory with TypeScript rule packs. Redaction happens in the current browser tab. Original logs are not written to `localStorage`.

CLI and MCP use the same engine, but operate on local file paths and return summaries instead of raw matches.

## Images

Image Redactor decodes local `PNG / JPEG / WebP` files in browser memory and applies solid black fill, mosaic, or 3-pass box blur directly on Canvas pixel buffers via `@maskrail/image-redactor-core`. Exports re-encode pixels from a clean `<canvas>`, stripping EXIF tags, GPS data, and embedded preview thumbnails.

## Network Requests

MaskRail does not send logs, text file contents, images, redaction coordinates, or generated outputs to a server.

Static assets and the service worker load only from the same deployment origin.

## Offline Cache

Production builds generate a versioned service worker precache manifest containing the main bundle, every published page chunk, and same-origin static assets. After the first online load completes, the app can refresh and open published routes offline. MaskRail does not store user content in Cache Storage.
