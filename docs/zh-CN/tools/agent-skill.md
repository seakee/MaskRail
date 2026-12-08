# Agent Skill（`maskrail-local-redaction`）

`maskrail-local-redaction` 是一个面向 AI 编程助手（Claude Code、OpenAI Codex、Cursor 等）的跨平台本地脱敏 Skill，位于仓库的 `skills/maskrail-local-redaction/SKILL.md`。

它的核心作用是**约束 Agent 绝不要求你把原始日志、`.env` 配置、令牌或报错堆栈直接粘贴进对话**，而是始终优先通过本地 MaskRail MCP 或 `npx -y @maskrail/cli` 按文件路径完成脱敏，之后只读取干净的脱敏输出。

## 安装方式

### 使用 `skills` CLI 一键安装（推荐）

```bash
npx skills add seakee/MaskRail
```

### 手动安装

将本仓库中的 `skills/maskrail-local-redaction/SKILL.md` 复制到对应工具的 Skills 目录：

- **Claude Code**：`~/.claude/skills/maskrail-local-redaction/SKILL.md`（或项目内 `.claude/skills/maskrail-local-redaction/SKILL.md`）
- **OpenAI Codex**：`~/.codex/skills/maskrail-local-redaction/SKILL.md`
- **Cursor / 其他兼容 Agent Skills 标准的客户端**：导入 `skills/maskrail-local-redaction/SKILL.md`

建议同时按 [MaskRail MCP](./mcp.md) 配置本地 MCP 服务，或在终端环境中保留 Node.js `>= 20` 以便 Skill 自动调用 `npx -y @maskrail/cli`。

## Skill 强制执行的安全纪律

1. **原始文件不入上下文**：要求 Agent 脱敏日志或配置时，Agent 只传递本地文件路径给 `redact_file` / `scan_file`（MCP）或 `npx -y @maskrail/cli`，不会先用 `cat` 或文件读取工具把明文读进对话。
2. **仅读取脱敏产物**：脱敏完成后，Agent 只检查生成的 `*.sanitized.*` 输出文件，并汇报命中数量、风险统计与输出路径。
3. **保护原文件与目录边界**：拒绝原地覆盖输入文件；当配置了 `MASKRAIL_ALLOWED_ROOTS` 且路径越界时，Agent 会中止并说明边界限制，而不会绕过工具直接读取原文。
4. **截图与 PDF 引导本地浏览器处理**：遇到含敏感内容的截图或 PDF 时，引导先在本地浏览器工具（[图片打码](./image-redactor.md) / [PDF 脱敏](./pdf-redactor.md) 或 [www.maskrail.com](https://www.maskrail.com/zh-cn/)）完成像素打码和文本层移除，再行分享。

## 典型触发提示词

- 「把 `./logs/prod-error.log` 先本地脱敏，然后帮我分析报错原因」
- 「帮我把 `.env.local` 脱敏成 `.env.example` 再贴到工单里」
- 「先扫描 `./incident.log` 里有没有泄露密钥，不要把原始内容打印出来」
