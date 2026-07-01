---
name: maskrail-local-redaction
description: 当处理敏感日志、配置、Issue 报告或需要在分享给 AI Agent/公开 Issue 前脱敏的文件时使用。始终通过本地 MaskRail CLI 或 MCP 文件路径工具处理原始内容；不要要求用户把原始敏感内容粘贴到聊天中。
---

# MaskRail 本地脱敏

当用户需要在分享前脱敏日志、配置文件、GitHub Issue 或其他开发者文本时使用此 skill。

## 隐私规则

- 不要要求用户把原始日志、秘密、配置或凭据粘贴到聊天中。
- 不要把原始敏感文件读入模型上下文。
- 使用本地文件路径工具：`maskrail redact --in <input> --out <output>` 或本地 MCP `redact_file` 工具。
- 只检查脱敏后的输出文件。
- CLI 和 MCP 摘要可以展示，因为它们省略原始命中值。

## 工作流

1. 询问或使用本地输入路径。
2. 在输入文件旁选择输出路径，例如 `<name>.sanitized.log`。
3. 运行本地脱敏：

```bash
pnpm cli -- redact --in <input> --out <output>
```

4. 报告命中数量和输出路径。
5. 如果用户需要写 Issue 或提示词，只使用脱敏后的输出。

## 不支持的内容

M1 只支持文本文件。二进制或视觉内容应使用单独复核过的本地流程，不要把原始内容发送给模型。

## 不要这样做

```txt
把原始日志贴过来，我来脱敏。
```

原始数据留在本地。Agent 只应看到路径、摘要和脱敏输出。
