# MaskRail MCP

MaskRail MCP 让助手通过文件路径扫描或脱敏本地 UTF-8 文本文件，避免把原始内容发进聊天上下文。

## 工具

- `scan_file`：扫描本地 UTF-8 文本文件，并返回计数和规则摘要。
- `redact_file`：写入本地脱敏输出文件，并返回计数和 `outputPath`。除非传入 `overwrite: true`，否则拒绝覆盖已存在的输出文件。
- `list_rule_packs`：列出内置规则包。

## 隐私契约

工具接收本地文件路径，而不是原始文本。工具响应不包含原始命中值或原始文件内容。

配合助手使用 MCP 时，应把文件路径传给本地工具。不要先把原始日志粘贴进聊天，再要求 MaskRail 脱敏。

## MCP 服务

当前实现是一个最小 stdio JSON-RPC 服务，消息按换行分隔。

```bash
node packages/mcp/src/index.js
```

它支持：

- `initialize`
- `tools/list`
- `tools/call`
- `ping`

## 可选路径边界

设置 `MASKRAIL_ALLOWED_ROOTS` 可以限制 MCP 只访问一个或多个根目录。使用当前平台的路径分隔符，例如：

```bash
MASKRAIL_ALLOWED_ROOTS="/Users/me/project:/tmp/maskrail" node packages/mcp/src/index.js
```
