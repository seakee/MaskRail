# MaskRail CLI

MaskRail CLI（`@maskrail/cli`）是面向终端、CI 脚本与 AI 编程工作流的本地文件脱敏工具，用于直接处理本地已有的 UTF-8 文本文件，在无需打开浏览器的情况下输出 JSON 摘要或脱敏副本。

## 快速开始（Node.js >= 20）

无需克隆仓库，直接通过 `npx` 运行：

```bash
# 扫描敏感信息（仅打印计数与规则摘要，不打印原文）
npx -y @maskrail/cli scan --in ./server.log

# 脱敏并输出到新的本地文件
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log

# 显式允许覆盖已有输出文件
npx -y @maskrail/cli redact --in ./server.log --out ./server.sanitized.log --overwrite

# 查看内置规则包列表
npx -y @maskrail/cli rule-packs
```

也可以全局安装后直接使用 `maskrail` 命令：

```bash
npm install -g @maskrail/cli
maskrail --version
maskrail redact --in ./server.log --out ./server.sanitized.log
```

在开源仓库本地开发时仍可执行：

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- rule-packs
```

## 隐私与安全契约

- CLI 从本地文件读取原始内容，并将脱敏结果写入新的本地文件，全程无网络请求。
- stdout 打印的 JSON 摘要只包含本地路径、命中数量、风险级别分布与规则名称，**不包含原始命中值或原文内容**。
- 默认拒绝覆盖输入文件，也拒绝覆盖已存在的输出文件；只有明确希望替换既有脱敏产物时才传入 `--overwrite`。

## 可选规则包、语言/区域适配与目录边界

支持通过 `--locale` / `--region` 覆盖默认区域 PII 规则包，或通过 `--packs` 指定逗号分隔的精确规则包（`--packs` 始终优先生效），并可通过 `--roots` 或环境变量 `MASKRAIL_ALLOWED_ROOTS` 限制允许访问的目录边界（自动防符号链接逃逸）：

```bash
npx -y @maskrail/cli redact \
  --in ./server.log \
  --out ./server.sanitized.log \
  --locale zh-CN \
  --roots "$PWD"

# 启用全部全球规则包并叠加多个区域 PII 规则包
npx -y @maskrail/cli scan --in ./audit.log --region CN,US,EU

# 或显式指定规则包（始终优先于 --locale / --region）
npx -y @maskrail/cli redact \
  --in ./server.log \
  --out ./server.sanitized.log \
  --packs general,ai-api,github \
  --roots "$PWD"
```
如需在 AI 编程助手中免手动敲命令，推荐同时配置 [MaskRail MCP](./mcp.md) 与 [Agent Skill](./agent-skill.md)。
