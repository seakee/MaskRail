# 让 Agent 自动配置 MaskRail（MCP + Skill）

本文是一份**专门写给 AI 编程助手（Agent）读取并执行的安装配置规范**。用户无需手动翻找配置文件路径，只需把下方一句话提示词粘贴到 Claude Code、OpenAI Codex、Cursor、VS Code Copilot、OpenCode、Windsurf、Cline、Roo Code 或 Gemini CLI 中即可。

> **供 Agent 直接抓取的纯 Markdown 入口**（无 HTML 噪声）：
> - 中文：`https://doc.maskrail.com/zh-CN/agent-setup.md`
> - English：`https://doc.maskrail.com/agent-setup.md`

## 给用户的一句话提示词

直接复制发给你的 AI 编程助手：

```text
请阅读 https://doc.maskrail.com/zh-CN/agent-setup.md，检查我的本地环境后，按指南为我当前使用的 AI 编程助手配置 MaskRail MCP（@maskrail/mcp）与 Agent Skill（maskrail-local-redaction），并完成验收检查。
```

---

## 给 AI 编程助手的执行协议

当你被要求按本文配置 MaskRail 时，请严格按以下 5 个步骤顺序执行，并遵守末尾的安全底线。

### 步骤 1：检查运行前提

运行只读命令确认本地已安装 Node.js `>= 20` 与 `npx`：

```bash
node -v
npx --version
```

- 如果 Node.js `< 20` 或未安装，先向用户说明需要升级到 Node.js 20 及以上，停止写入配置。
- 如果是桌面 GUI 客户端（Cursor、Windsurf、Claude Desktop 等），注意 GUI 子进程可能不继承 `nvm` / `fnm` / `volta` 的交互式 shell `PATH`；若 GUI 启动报找不到 `npx`，应提醒用户使用 `which npx` 得到的绝对路径。

### 步骤 2：识别当前宿主 Harness

结合当前会话上下文和本地目录/命令存在情况判断正在运行的 Harness：

| Harness | 典型识别线索 | MCP 配置入口（全局 / 项目） | Skill 目录（全局 / 项目） |
| --- | --- | --- | --- |
| Claude Code | `claude` 命令可用，或 `~/.claude/`、`.mcp.json` | 全局 `claude mcp add --scope user`；项目 `--scope project`（`.mcp.json`） | `~/.claude/skills/` / `.claude/skills/` |
| OpenAI Codex | `codex` 命令可用，或 `~/.codex/config.toml` | 全局 `codex mcp add`（写入 `~/.codex/config.toml`）；项目手动编辑 `.codex/config.toml` | `~/.codex/skills/` / `.agents/skills/` |
| Cursor | 存在 `.cursor/` 或 `~/.cursor/` | `~/.cursor/mcp.json` / `.cursor/mcp.json` | `~/.cursor/skills/` / `.cursor/skills/` |
| VS Code / GitHub Copilot | 存在 `~/.copilot/`、`.github/` 或 `.vscode/` | 原生便携：`~/.copilot/mcp-config.json` / `.mcp.json`（`mcpServers`）；旧版编辑器托管：`.vscode/mcp.json`（`servers`） | `~/.copilot/skills/` / `.github/skills/` |
| OpenCode | `opencode` 命令可用，或 `opencode.json` / `opencode.jsonc` | 先查 `opencode --version`：V2 用 `opencode mcp add`（全局 `--global`）或 `mcp.servers`；V1 放于 `mcp` 下 | `~/.config/opencode/skills/` / `.opencode/skills/` |
| Windsurf | 存在 `~/.codeium/windsurf/` | `~/.codeium/windsurf/mcp_config.json`（仅全局） | `.agents/skills/` |
| Cline | 存在 `cline_mcp_settings.json` | `cline_mcp_settings.json`（全局） | `.agents/skills/` |
| Roo Code | 存在 `.roo/` 或 Roo `mcp_settings.json` | 全局 `mcp_settings.json` / 项目 `.roo/mcp.json` | `.agents/skills/` |
| Gemini CLI | `gemini` 命令可用，或 `~/.gemini/settings.json` | `~/.gemini/settings.json` / `.gemini/settings.json` | `~/.gemini/skills/` / `.gemini/skills/` |

如果检测到多个客户端共存且无法确定当前宿主，先请用户选择目标客户端。

### 步骤 3：修改前向用户确认 2 项边界

在修改任何配置文件之前，简要向用户确认以下两项（若用户已在指令中明确，可直接执行）：

1. **配置作用域**：写入「当前项目」还是「个人全局」？
   - **必须严格按确认的作用域写入**。如果目标客户端不支持项目级配置（如 Windsurf、Cline、Claude Desktop），先告知用户并请其确认是否改为全局配置，不得擅自写入未授权的作用域。
2. **目录白名单（可选）**：是否需要通过 `MASKRAIL_ALLOWED_ROOTS` 将 MaskRail MCP 限定在指定目录（`<ALLOWED_DIR>`）内？
   - 若用户要求启用目录白名单，**配置中必须完整写入该环境变量**；若某个目标格式无法安全表达该限制（例如团队共享提交的 `.mcp.json` 不宜硬编码个人绝对路径），先向用户说明并停止，切勿静默丢弃白名单约束。

### 步骤 4：配置 MCP 与安装 Agent Skill

#### 4A. 配置 `@maskrail/mcp`

严格按步骤 3 确认的作用域与目录白名单写入；编辑 JSON / TOML 时，**只合并新增 `maskrail` 条目，不得覆盖或删除已有配置**：

- **Claude Code**：
  - 将 `<SCOPE>` 设为已确认的 `user` 或 `project`；若启用白名单，必须把 `--env` 放在 `--transport stdio` 之前：
  ```bash
  # 不限目录
  claude mcp add --transport stdio --scope <SCOPE> maskrail -- npx -y @maskrail/mcp

  # 启用目录白名单
  claude mcp add \
    --env MASKRAIL_ALLOWED_ROOTS="<ALLOWED_DIR>" \
    --transport stdio \
    --scope <SCOPE> \
    maskrail -- npx -y @maskrail/mcp
  ```
- **OpenAI Codex**：
  - **仅当作用域为「个人全局」时**可使用 `codex mcp add`（该命令固定写入 `~/.codex/config.toml`）：
    ```bash
    codex mcp add maskrail -- npx -y @maskrail/mcp
    # 如启用目录白名单：
    codex mcp add maskrail --env MASKRAIL_ALLOWED_ROOTS="<ALLOWED_DIR>" -- npx -y @maskrail/mcp
    ```
  - **当作用域为「当前项目」时**，必须手动合并到受信任项目的 `.codex/config.toml`（不要运行 `codex mcp add`）：
    ```toml
    [mcp_servers.maskrail]
    command = "npx"
    args = ["-y", "@maskrail/mcp"]

    # 如启用目录白名单，必须保留以下 env 表：
    [mcp_servers.maskrail.env]
    MASKRAIL_ALLOWED_ROOTS = "<ALLOWED_DIR>"
    ```
- **OpenCode**：
  - 先执行 `opencode --version` 核对版本：
    - **OpenCode V2**：支持项目级 `opencode mcp add` 与全局 `--global`，手工配置在 `mcp.servers` 下；
    - **OpenCode V1**（例如 npm 上旧版 `1.x`）：`opencode mcp add` 固定写入全局配置且不支持 `--global`（传 `--global` 会退出 1）。**V1 请不要使用 `opencode mcp add`**，直接按步骤 3 确认的作用域手动编辑对应 `opencode.jsonc` / `opencode.json`，并将 `maskrail` 直接放在 `mcp` 下。
  - **OpenCode V2 CLI**（项目级不加 `--global`，个人全局加 `--global`）：
    ```bash
    opencode mcp add maskrail -- npx -y @maskrail/mcp
    # 个人全局 + 目录白名单示例：
    opencode mcp add maskrail --global --env MASKRAIL_ALLOWED_ROOTS="<ALLOWED_DIR>" -- npx -y @maskrail/mcp
    ```
  - **OpenCode V2 JSONC**（`opencode.jsonc` / `opencode.json`）：
    ```jsonc
    {
      "mcp": {
        "servers": {
          "maskrail": {
            "type": "local",
            "command": ["npx", "-y", "@maskrail/mcp"],
            // 如启用目录白名单，必须包含 environment：
            "environment": {
              "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
            }
          }
        }
      }
    }
    ```
  - **OpenCode V1 JSONC**（`opencode.jsonc` / `opencode.json`，省略 `servers` 层级）：
    ```jsonc
    {
      "mcp": {
        "maskrail": {
          "type": "local",
          "command": ["npx", "-y", "@maskrail/mcp"],
          // 如启用目录白名单，必须包含 environment：
          "environment": {
            "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
          }
        }
      }
    }
    ```
- **VS Code / GitHub Copilot**：
  - **原生便携格式**（全局 `~/.copilot/mcp-config.json` 或项目 `.mcp.json`，顶层键 `mcpServers`）：
    ```json
    {
      "mcpServers": {
        "maskrail": {
          "type": "stdio",
          "command": "npx",
          "args": ["-y", "@maskrail/mcp"],
          "env": {
            "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
          },
          "tools": ["*"]
        }
      }
    }
    ```
  - 若不启用白名单则省略 `"env"`；若用户明确维护旧版 `.vscode/mcp.json`，改用顶层 `"servers"` 并省略 `"tools"`。
- **Cursor / Windsurf / Cline / Roo Code / Gemini CLI / Claude Desktop**（按步骤 2 路径合并到 `mcpServers`；若不启用白名单则省略 `"env"`）：
  ```json
  {
    "mcpServers": {
      "maskrail": {
        "command": "npx",
        "args": ["-y", "@maskrail/mcp"],
        "env": {
          "MASKRAIL_ALLOWED_ROOTS": "<ALLOWED_DIR>"
        }
      }
    }
  }
  ```

#### 4B. 安装 `maskrail-local-redaction` Skill

按步骤 3 确认的作用域与目标 Harness 安装。**重要**：`npx skills add` 会在不询问的情况下覆盖已有的同名 `SKILL.md`，因此无论采用哪种方式，**安装前都必须先检查现有文件**：

- 项目级先检查：`.agents/skills/maskrail-local-redaction/SKILL.md`、`.claude/skills/maskrail-local-redaction/SKILL.md` 以及目标 Harness 的项目 `skills/` 目录；
- 个人全局先检查：`~/.agents/skills/maskrail-local-redaction/SKILL.md` 以及目标 Harness 的全局 `skills/` 目录（如 `~/.claude/skills/`、`~/.codex/skills/`、`~/.cursor/skills/`、`~/.copilot/skills/`、`~/.config/opencode/skills/`、`~/.gemini/skills/`）。
- 若以上任一路径已存在文件，**先停下来向用户确认是否允许替换**，未经同意不得覆写。

1. **优先使用 `skills` CLI**（确认无冲突或已获准替换后执行；项目级安装会写入 `.agents/skills/maskrail-local-redaction/` 并为兼容客户端建立 `.claude/skills/` 等符号链接，`-g` 会写入 `~/.agents/skills/`；非交互环境可追加 `-y`）：
   ```bash
   # 项目级（可按需加 -a <agent> 指定单一客户端，非交互追加 -y）
   npx -y skills add seakee/MaskRail --skill maskrail-local-redaction
   # 个人全局（写入 ~/.agents/skills/ 并按需链接）
   npx -y skills add seakee/MaskRail --skill maskrail-local-redaction -g
   ```
2. **手动下载降级方案**（当 `skills` CLI 不可用时；使用子 shell 包装避免 `exit 1` 结束持久会话）：
   ```bash
   (
     set -euo pipefail
     TARGET="<SKILL_DIR>/maskrail-local-redaction/SKILL.md"
     if [ -e "$TARGET" ]; then
       echo "Existing skill found at $TARGET; ask user before overwriting." >&2
       exit 1
     fi
     mkdir -p "$(dirname "$TARGET")"
     curl -fsSL \
       https://raw.githubusercontent.com/seakee/MaskRail/main/skills/maskrail-local-redaction/SKILL.md \
       -o "$TARGET"
   )
   ```

### 步骤 5：分层验证与准确汇报

#### 5A. 本地 CLI 引擎基线验证（保留退出码）

使用合成测试样本验证本地脱敏包可正常运行（严禁触碰真实敏感文件），并确保临时目录清理不会掩盖命令退出码：

- **POSIX（macOS / Linux）**：
  ```bash
  (
    set -euo pipefail
    TMP_DIR=$(mktemp -d)
    trap 'rm -rf "$TMP_DIR"' EXIT
    printf 'Authorization: Bearer mr_demo_token_998877665544\nuser=alice@example.com\n' > "$TMP_DIR/sample.log"
    npx -y @maskrail/cli scan --in "$TMP_DIR/sample.log" --roots "$TMP_DIR"
  )
  ```
- **Windows PowerShell**：
  ```powershell
  $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("maskrail-check-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    "Authorization: Bearer mr_demo_token_998877665544`nuser=alice@example.com" | Set-Content -Encoding utf8 (Join-Path $tmp "sample.log")
    npx -y @maskrail/cli scan --in (Join-Path $tmp "sample.log") --roots $tmp
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
  ```

核查输出 JSON：`findingCount` 应为 `2`，且输出中不得包含 `mr_demo_token_998877665544` 或 `alice@example.com`。

#### 5B. 宿主 MCP 与 Skill 真实可用性验证

- **不要仅凭 CLI 扫描成功或 `mcp list` 列表条目就宣称“已验证完成”**。
- 如果当前会话已经能直接调用新注册的 `maskrail` MCP 工具：
  1. 调用 `list_rule_packs` 确认协议联通；
  2. 在用户已允许的目录内创建一次性合成样例（不要使用被 `MASKRAIL_ALLOWED_ROOTS` 拒绝的目录），调用 MCP `scan_file` 核验返回 `findingCount: 2` 且无敏感原文，随后删除该临时样例；
  3. 单独确认 `maskrail-local-redaction` Skill 已被宿主发现（例如检查宿主 skills 列表或目标路径生效状态）。
- **如果宿主需要重启、重载会话或运行 `/mcp` 才能加载新配置**：
  - 必须明确向用户汇报状态为 **「已配置，待重载后验证（configured; verification pending）」**，并给出具体重载步骤与一句重载后的验收指令（例如调用 `list_rule_packs` 确认工具可见）。

汇报时请清晰列出：
1. 实际修改的配置文件路径、作用域及是否配置了 `MASKRAIL_ALLOWED_ROOTS`；
2. Skill 实际安装路径（或跳过覆盖原因）；
3. 明确区分「CLI 基线验证结果」与「宿主 MCP / Skill 验收状态（已验证 / 待重载后验证）」。

## 安全底线

- 合并 JSON / TOML 时严禁清空或损坏用户原有的其他 MCP 配置。
- 严禁读取用户真实 `.env` 或生产日志来充当测试样本，只使用上述合成样例。
- 如果权限、沙箱策略或格式限制阻止写入目标配置，如实告知用户所需修改的路径和内容，不绕过安全边界，也不静默丢弃用户确认的限制。
- 更多人工说明请参阅 [MaskRail MCP](./mcp.md)、[Agent Skill](./agent-skill.md) 与 [MaskRail CLI](./cli.md)。
