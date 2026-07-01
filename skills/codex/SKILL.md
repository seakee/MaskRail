---
name: maskrail-local-redaction
description: Use when handling sensitive logs, configs, issue reports, or files that need redaction before sharing with an AI agent or public issue. Always route raw content through local MaskRail CLI or MCP file-path tools; never ask the user to paste raw sensitive content into the chat.
---

# MaskRail Local Redaction

Use this skill when a user needs to redact logs, config files, GitHub issues, or other developer text before sharing.

## Privacy rules

- Do not ask the user to paste raw logs, secrets, configs, or credentials into chat.
- Do not read raw sensitive files into model context.
- Use local file-path tooling: `maskrail redact --in <input> --out <output>` or the local MCP `redact_file` tool.
- Inspect sanitized output files only after redaction.
- CLI and MCP summaries are safe to show because they omit raw findings.

## Workflow

1. Ask for, or use, a local input path.
2. Choose an output path next to the input, such as `<name>.sanitized.log`.
3. Run local redaction:

```bash
pnpm cli -- redact --in <input> --out <output>
```

4. Report the finding counts and output path.
5. If the user needs help writing an issue or prompt, use only sanitized output.

## Unsupported content

M1 only supports text files. For binary or visual content, use a separate reviewed local workflow and do not send raw content to the model.

## Never do this

```txt
Paste the raw log here and I will redact it.
```

Raw data stays local. Agents should see only paths, summaries, and sanitized outputs.
