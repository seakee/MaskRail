# MaskRail CLI

MaskRail CLI（`@maskrail/cli`）是面向终端、管道流、CI 门禁、系统快捷键与 AI 编程工作流的本地脱敏工具，用于直接处理本地 UTF-8 文本文件、目录或标准输入流，在无需打开浏览器的情况下输出 JSON 摘要或脱敏结果。

## 快速开始（Node.js >= 20）

无需克隆仓库，直接通过 `npx` 运行：

```bash
# 扫描单个文件（仅打印计数与规则摘要，不打印原文）
npx -y @maskrail/cli scan --in ./server.log

# 脱敏并原子写入新的本地文件（自动校验并创建多级新目录）
npx -y @maskrail/cli redact --in ./server.log --out ./sanitized/server.log

# 显式允许覆盖已有输出文件
npx -y @maskrail/cli redact --in ./server.log --out ./sanitized/server.log --overwrite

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

## 标准输入管道（`--stdin`）与剪贴板一键脱敏

`--stdin` 采用有界内存单次缓冲读取，保障跨行私钥与一致占位符编号：

- `redact --stdin` 的 `stdout` **仅输出纯净脱敏文本**，适合直接接入管道或剪贴板；传入 `--stats-stderr` 可将 JSON 摘要单独输出到 `stderr`。
- 当输入超过 `--max-bytes` 上限、检测到二进制 NUL 字节或非法 UTF-8 时，CLI 立即失败退出（退出码 `1`），`stdout` 保持零输出，且 `stderr` 不包含原始敏感片段。

```bash
# 管道脱敏并把统计摘要写往 stderr
cat ./server.log | maskrail redact --stdin --stats-stderr > ./server.sanitized.log

# 扫描管道流（stdout 输出 JSON 摘要）
git diff | maskrail scan --stdin --fail-on-findings
```

### 剪贴板一键脱敏模板（macOS / Linux）

配合系统快捷键或启动器，无需打开浏览器即可完成跨应用剪贴板就地净化：

```bash
# macOS 终端（也可直接放进 macOS Shortcuts「运行 Shell 脚本」或 Raycast Script Command 绑定全局热键）
pbpaste | maskrail redact --stdin | pbcopy

# Linux Wayland（wl-clipboard）
wl-paste | maskrail redact --stdin | wl-copy

# Linux X11（xclip）
xclip -o -selection clipboard | maskrail redact --stdin | xclip -i -selection clipboard
```

> **macOS Shortcuts / Raycast 提示**：图形应用启动的 Shell 通常不加载 `.zshrc` 中的 `PATH`，在脚本中建议使用 `maskrail` 或 `node` 的绝对路径（例如 `/opt/homebrew/bin/maskrail`）。

## CI 与 Pre-commit 门禁（`--fail-on-findings`）

`maskrail scan` 支持与 CI、Git Hooks 无缝集成的确定性退出码：

| 退出码 | 含义 |
| --- | --- |
| `0` | 扫描通过（未发现达到 `--min-risk` 阈值的命中，或未开启 `--fail-on-findings`） |
| `2` | 开启 `--fail-on-findings` 且发现至少 1 条达到 `--min-risk` 阈值的命中 |
| `1` | 参数错误、文件/配置非法、二进制或越界拒绝等任意异常（Fail-Closed） |

```bash
# 仅在命中 high 风险敏感信息时阻断提交或流水线
maskrail scan --dir ./logs --fail-on-findings --min-risk high

# Git pre-commit 门禁示例（扫描暂存区 diff）
git diff --cached | maskrail scan --stdin --fail-on-findings --min-risk medium
```

## 目录批处理（`--dir` / `--out-dir`）

对整个日志目录或配置目录执行递归扫描与脱敏：

```bash
# 递归扫描目录（仅处理匹配的 .log 与 .env 文件）
maskrail scan --dir ./logs --glob "**/*.{log,env}"

# 批量脱敏到独立输出目录
maskrail redact --dir ./logs --out-dir ./logs-sanitized --glob "**/*.{log,env}" --roots "$PWD"
```

目录批处理内置以下安全边界：

- 跳过全部符号链接（文件与目录均不跟随，计入 `skippedSymlinks`）。
- 强制排除 `.git`、`node_modules` 及 `--out-dir` 物理目录自身，且禁止 `--out-dir` 与 `--dir` 相同。
- 自动跳过二进制文件、损坏 UTF-8 文件与超大文件（默认单文件上限 `10 MiB`，硬顶 `50 MiB`，可通过 `--max-bytes` 收紧），并分别统计到 `skippedBinary`、`skippedInvalidUtf8`、`skippedOversized` 与 `skippedIgnored`。

## 声明式配置（`maskrail.config.json`）

CLI 默认会在当前工作目录按顺序自动查找 `maskrail.config.json` 与 `.maskrailrc.json`（受 `--roots` 约束）；也可通过 `--config <file.json>` 显式指定，或通过 `--no-config` 禁用自动发现。

配置**严格限定为纯声明式 `.json`**，拒绝 `.js` / `.mjs` / `.cjs` / `.ts` 等可执行格式，并在所有摘要结果中透明回传 `configPath`、`allowlistedCount`、`disabledPackIds`、`disabledRuleIds` 与 `customRuleCount`：

```json
{
  "locale": "zh-CN",
  "regions": ["CN", "US"],
  "disabledPackIds": ["nginx"],
  "disabledRuleIds": ["file-path"],
  "allowlist": {
    "hashes": [
      "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    ],
    "literals": ["demo_placeholder_value"],
    "ignorePaths": ["fixtures/**", "**/*.bak"]
  },
  "customRules": [
    {
      "id": "acme-internal-token",
      "name": "ACME Internal Token",
      "pattern": "ACME_KEY_[A-Z0-9]{16}",
      "flags": "i",
      "risk": "high",
      "category": "custom",
      "placeholder": "ACME_TOKEN"
    }
  ]
}
```

配置校验安全护栏：

- **允许列表优先使用哈希**：推荐使用 `sha256:<64-hex>` 避免在配置文件中存放明文密钥；`literals` 要求至少 4 个非空白字符。
- **自定义规则 ReDoS 与全通配防护**：`pattern` 最长 256 字符，仅允许 `i` / `m` / `u` 标志（引擎内部自动附加 `g`），拒绝嵌套量词（如 `(a+)+`、`(\w+)*`、`(a|aa)+`）、相邻量词（`++`/`*+`/`+*`）、反向引用（`\1`）、无界后行断言与全通配模式（`.*`、`.+`、`[\s\S]*`）。

## 隐私与安全契约

- 单次 `Buffer` 读取与内存脱敏，消除双次读取偏移竞态；文件写入采用同目录随机临时文件（`0600`）+ 原子 `rename`，全程零网络请求。
- `scan` 与文件/目录模式 `redact` 打印的 JSON 摘要仅包含路径、计数、风险分布、规则名称及配置透明度字段，**不包含原始命中值或原文内容**。
- 默认拒绝覆盖输入文件与已有输出文件；只有明确希望替换既有脱敏产物时才传入 `--overwrite`。

## 可选规则包、语言/区域适配与目录边界

支持通过 `--locale` / `--region` 覆盖默认区域 PII 规则包，或通过 `--packs` 指定逗号分隔的精确规则包（`--packs` 始终优先生效），并可通过 `--roots` 或环境变量 `MASKRAIL_ALLOWED_ROOTS` 限制允许访问的目录边界（自动防符号链接逃逸，且对多级新建输出目录做祖先 `realpath` 校验）：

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
