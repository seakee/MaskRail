# MaskRail MCP

MaskRail MCP lets an assistant scan or redact local UTF-8 text files by path, without sending raw content through chat.

## Tools

- `scan_file`: scans a local UTF-8 text file and returns counts and rule summaries.
- `redact_file`: writes a sanitized local output file and returns counts plus `outputPath`. It refuses to overwrite existing output files unless `overwrite: true` is passed.
- `list_rule_packs`: lists built-in rule packs.

## Privacy contract

Tools accept local file paths instead of raw text. Tool responses do not include raw matched values or original file content.

When using MCP with an assistant, pass file paths to the local tools. Do not paste raw logs into chat and then ask MaskRail to redact them.

## MCP server

The current implementation is a minimal stdio JSON-RPC server with newline-delimited messages.

```bash
node packages/mcp/src/index.js
```

It supports:

- `initialize`
- `tools/list`
- `tools/call`
- `ping`

## Optional path boundary

Set `MASKRAIL_ALLOWED_ROOTS` to restrict MCP file access to one or more roots. Use the platform path delimiter, for example:

```bash
MASKRAIL_ALLOWED_ROOTS="/Users/me/project:/tmp/maskrail" node packages/mcp/src/index.js
```
