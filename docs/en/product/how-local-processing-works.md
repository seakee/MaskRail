# How Local Processing Works

MaskRail has local-first browser and file-path tools. Each one is designed to keep raw content close to the user.

## Text

Log Sanitizer scans text in memory with TypeScript rule packs. Redaction happens in the current browser tab. Original logs are not written to `localStorage`.

CLI and MCP use the same engine, but operate on local file paths and return summaries instead of raw matches.

## Network Requests

MaskRail does not send logs, text file contents, or generated redaction output to a server.

Static assets and the service worker may load from the same deployment origin.

## Offline Cache

Production builds register a service worker that caches the static app shell and same-origin static assets. MaskRail does not store user content in Cache Storage.
