# Contributing

[简体中文](CONTRIBUTING.zh-CN.md)

Thanks for helping improve MaskRail. The most useful contributions are precise, testable, and careful with sensitive data.

Good contribution areas include:

- New redaction rules
- Rule examples
- False positive fixes
- False negative fixes
- UI improvements
- Documentation
- Self-hosting guides

## Development

Run the project from the repository root:

```bash
corepack enable
pnpm install
pnpm dev
```

This repository is a pnpm monorepo:

- `apps/studio`: browser app.
- `packages/core`: scan and redact engine.
- `packages/rules`: built-in rule packs.
- `packages/cli`: local text file CLI.
- `packages/mcp`: local MCP server for file-path tools.
- `skills/maskrail-local-redaction`: cross-platform agent redaction skill (`SKILL.md`).

See [Project structure](docs/en/development/project-structure.md) for the workspace layout and dependency flow. See [Capabilities](docs/en/product/capabilities.md) for the product capability map.

Run checks:

```bash
pnpm check
```

## Rule contributions

See `docs/en/development/rule-authoring.md`.

Rules should:

- Preserve diagnostic value when possible.
- Avoid overly broad regular expressions.
- Include examples.
- Include tests for expected matches and important non-matches.
- Never store or submit real secrets.

## Capability changes

When adding or changing a user-facing capability, update the matching docs:

- `docs/en/product/capabilities.md` and localized counterparts for capability behavior, entrypoints, outputs, and privacy boundaries.
- `README.md` if the public capability summary changes.
- `docs/en/development/rule-coverage.md` and localized counterparts when detection coverage changes.

## Security

Do not include real secrets in issues, tests, docs, examples, or pull requests.

Security issues should be reported privately. See `SECURITY.md`.
