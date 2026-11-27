# Privacy

[简体中文](PRIVACY.zh-CN.md)

MaskRail is designed so sensitive content can be cleaned before it leaves your machine.

## What Stays Local

- Text inputs are processed in the browser or by local CLI/MCP file tools.
- Original text inputs are not written to `localStorage`.
- Studio disables spell checking, autocorrect, and automatic capitalization for sensitive text fields.
- CLI and MCP responses return paths, counts, risks, and rule summaries. They do not return raw matched values.

The app and local tools do not upload file contents.

## Accounts and Analytics

MaskRail does not require an account.

MaskRail does not include analytics today. If analytics are added later, they must be limited to non-content events such as page views or feature usage counts. They must not collect logs, file contents, redaction results, or generated text.

## Browser Cache

The service worker only caches static application assets from the same origin. It does not cache user logs or generated redaction output.

Browser extensions may still read page content. Review installed extensions and disable enhanced spell checking that may send typed text to an external service before processing real sensitive content.

## How to Verify

1. Open browser DevTools.
2. Open the Network tab.
3. Load MaskRail Studio.
4. Use Log Sanitizer and Rule Tester.
5. Confirm that no request sends user content.

JavaScript assets, the service worker, and the cached static app shell are loaded from the same static deployment.

## Local File Workflows

Use local file paths with MaskRail CLI or MCP:

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
```

Review sanitized output files after local redaction.
