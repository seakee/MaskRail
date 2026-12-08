# Agent Skill（`maskrail-local-redaction`）

`maskrail-local-redaction` 是一个遵循开放 Agent Skills 规范（`SKILL.md` + YAML frontmatter）的跨平台本地脱敏技能，位于仓库的 `skills/maskrail-local-redaction/SKILL.md`。

它的作用是为 AI 编程助手提供**先脱敏、再排查**的操作指引：引导助手不要要求你把原始日志、`.env` 配置、令牌或报错堆栈贴进对话，而是优先调用本地 [MaskRail MCP](./mcp.md) 或 `npx -y @maskrail/cli` 按文件路径完成脱敏，之后仅读取脱敏后的安全副本。

> **安全边界说明**：Agent Skill 是写给模型的**工作流引导与提示纪律**，并非操作系统或沙箱级的硬性拦截控制。若需目录访问边界，请配合 MCP / CLI 的 `MASKRAIL_ALLOWED_ROOTS`（`--roots`）与宿主自身的权限确认机制使用；任何脱敏产物在对外发布前仍应由你人工复核。

## 与 MCP / CLI 的协作方式

| 组合方式 | 运行前提 | 实际行为 |
| --- | --- | --- |
| **MCP + Skill（推荐）** | Node.js ≥ 20 + 已接入 `@maskrail/mcp` + 已安装 Skill | Skill 引导助手在排查日志或配置前优先调用 MCP `redact_file` / `scan_file` 而非直接读取原文件；脱敏完成后仅读取 `*.sanitized.*` 产物（MCP 仅返回路径与计数元数据，不返回匹配原文） |
| **仅安装 Skill（零 MCP 配置）** | Node.js ≥ 20 + 允许执行本地 shell | Skill 引导助手在未连接 MCP 时改用 `npx -y @maskrail/cli` 在磁盘本地完成扫描或脱敏，终端仍仅输出元数据摘要 |
| **仅配置 MCP** | Node.js ≥ 20 + 已接入 `@maskrail/mcp` | 本地脱敏工具可用，但通常需要你显式提示助手调用 `maskrail` 工具 |

## 安装方式

### 方式一：使用 `skills` CLI 安装（推荐）

可显式指定技能名，以及项目级（默认）或全局（`-g`）与目标客户端（`-a <agent>`）：

```bash
# 安装到当前项目
npx skills add seakee/MaskRail --skill maskrail-local-redaction

# 安装到个人全局
npx skills add seakee/MaskRail --skill maskrail-local-redaction -g
```

### 方式二：让你的 AI 编程助手自动配置

直接把 [Agent 自动安装配置指南](./agent-setup.md)（纯 Markdown：`https://doc.maskrail.com/zh-CN/agent-setup.md`）交给当前助手，它会检查 Node.js 环境、向你确认作用域与目录限制，再配置 MCP 与 Skill 并执行验证。

### 方式三：手动复制到对应 Harness 目录

将仓库中的 `skills/maskrail-local-redaction/SKILL.md` 复制到你所用客户端的 Skills 目录：

| Harness / 客户端 | 个人全局路径 | 项目级路径 |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/maskrail-local-redaction/SKILL.md` | `.claude/skills/maskrail-local-redaction/SKILL.md` |
| OpenAI Codex | `~/.codex/skills/maskrail-local-redaction/SKILL.md` | `.agents/skills/maskrail-local-redaction/SKILL.md` |
| Cursor | `~/.cursor/skills/maskrail-local-redaction/SKILL.md` | `.cursor/skills/maskrail-local-redaction/SKILL.md` |
| VS Code / GitHub Copilot | `~/.copilot/skills/maskrail-local-redaction/SKILL.md` | `.github/skills/maskrail-local-redaction/SKILL.md` 或 `.agents/skills/maskrail-local-redaction/SKILL.md` |
| OpenCode | `~/.config/opencode/skills/maskrail-local-redaction/SKILL.md` | `.opencode/skills/maskrail-local-redaction/SKILL.md` 或 `.agents/skills/maskrail-local-redaction/SKILL.md` |
| Gemini CLI | `~/.gemini/skills/maskrail-local-redaction/SKILL.md` | `.gemini/skills/maskrail-local-redaction/SKILL.md` |
| 通用 Agent Skills 客户端 | 对应客户端的 `skills/` 目录 | `.agents/skills/maskrail-local-redaction/SKILL.md` |

## Skill 约定的工作流纪律

1. **原始文件不入上下文**：引导助手只将本地文件路径交给 `redact_file` / `scan_file`（MCP）或 `npx -y @maskrail/cli`，避免先用 `cat` 或文件读取工具把明文读进对话。
2. **仅读取脱敏产物**：脱敏完成后，助手只读取生成的 `*.sanitized.*` 输出文件，并汇报命中数量、风险级别与输出路径（注意路径本身仍可能包含用户名或项目名，且产物对外分享前应人工复核）。
3. **保护原文件与目录边界**：不原地覆盖输入文件；当 `MASKRAIL_ALLOWED_ROOTS` 阻止越界路径时，助手应停止并说明目录边界，而不是绕过工具直接读取原文。
4. **截图与 PDF 引导本地浏览器处理**：遇到含敏感内容的截图或 PDF 时，引导先在本地浏览器工具（[图片打码](./image-redactor.md) / [PDF 脱敏](./pdf-redactor.md) 或 [www.maskrail.com](https://www.maskrail.com/zh-cn/)）完成像素打码与文本层移除，确认后再分享。

## 典型触发提示词

- 「把 `./logs/prod-error.log` 先本地脱敏，然后帮我分析报错原因」
- 「帮我把 `.env.local` 本地脱敏成 `.env.sanitized`，我复核后再整理进工单」
- 「先扫描 `./incident.log` 里有没有泄露密钥，不要把原始内容打印出来」
