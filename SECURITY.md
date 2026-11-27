# Security

[简体中文](SECURITY.zh-CN.md)

MaskRail reduces accidental exposure, but it does not remove the need to review what you publish. Treat every export as something that still deserves a final human check.

## Reporting Security Issues

Please do not report security issues in public issues.

Use the repository's **Security -> Report a vulnerability** flow to send a private GitHub Security Advisory. Include:

- affected version or commit
- reproduction steps
- expected impact
- whether user content could be exposed

## Local Processing Design

MaskRail Studio is a static browser app. MaskRail CLI and MCP are local Node.js tools.

MaskRail does not include upload endpoints, user accounts, cloud APIs, server-side OCR, binary processing, visual processing, or remote file processing.

## Detection Limitations

Automatic detection can have false positives and false negatives. MaskRail does not promise 100% detection of every secret.

Review findings and exported output before sharing anything publicly.

## User Responsibilities

- Review every export before sharing.
- Do not publish if you are unsure whether a field is safe.
- Do not use MaskRail text tools for visual redaction; use a separate reviewed workflow for visible private content.
- Treat disabled findings as intentionally preserved content.
