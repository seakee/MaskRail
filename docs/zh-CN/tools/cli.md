# MaskRail CLI

MaskRail CLI 是面向 Agent 和 shell 工作流的本地文件接口。适合处理已经落在本地的 UTF-8 文本文件，并在不打开 Studio 的情况下得到 JSON 摘要或脱敏输出。

## 命令

开发时在仓库根目录运行：

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs
```

以 package binary 安装后，命令形态是：

```bash
maskrail scan --in ./server.log
maskrail redact --in ./server.log --out ./server.sanitized.log
maskrail redact --in ./server.log --out ./server.sanitized.log --overwrite
maskrail rule-packs
```

## 隐私契约

CLI 从本地文件读取原始内容，并将脱敏内容写入本地文件。它打印的 JSON 摘要包含本地路径、数量、风险摘要和规则摘要。

CLI 输出不包含原始命中值或原始文件内容。

默认情况下，`redact` 拒绝覆盖输入文件，也拒绝覆盖已存在的输出文件。只有明确要替换现有脱敏输出时才传入 `--overwrite`。

## 可选规则包

使用逗号分隔规则包 ID：

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --packs general,ai-api,github
```
