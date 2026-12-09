<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/readme/logo.svg">
  <img src="assets/readme/logo.svg" alt="MaskRail" width="256">
</picture>

<br />

**面向开发者、运维与 AI 协作场景的纯本地文本、截图与 PDF 脱敏工具箱**<br />
日志、配置、HAR 抓包、截图与 PDF 全程在本地内存处理——零数据上传、无需账号，Web / CLI / MCP / SDK 共享同一套 116 条确定性规则引擎。

<br />

[![MaskRail MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/seakee/MaskRail/badges/score.svg)](https://glama.ai/mcp/servers/seakee/MaskRail)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-io.github.seakee%2Fmaskrail-0D9488?style=flat&labelColor=1B2326&logo=modelcontextprotocol&logoColor=2DD4BF)](https://registry.modelcontextprotocol.io/v0.1/servers?search=maskrail)
[![@maskrail/cli](https://img.shields.io/npm/v/@maskrail/cli?style=flat&label=CLI&labelColor=1B2326&color=0F766E&logo=npm&logoColor=CBD5E1)](https://www.npmjs.com/package/@maskrail/cli)
[![@maskrail/mcp](https://img.shields.io/npm/v/@maskrail/mcp?style=flat&label=MCP&labelColor=1B2326&color=0F766E&logo=npm&logoColor=CBD5E1)](https://www.npmjs.com/package/@maskrail/mcp)
[![CI](https://img.shields.io/github/actions/workflow/status/seakee/MaskRail/pages.yml?branch=main&style=flat&label=CI&labelColor=1B2326&logo=githubactions&logoColor=CBD5E1)](https://github.com/seakee/MaskRail/actions/workflows/pages.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-334155?style=flat&labelColor=1B2326)](LICENSE)

<br />

[在线使用（9 语种）](https://www.maskrail.com/zh-cn/) &nbsp;·&nbsp; [使用文档](https://doc.maskrail.com/zh-CN/) &nbsp;·&nbsp; [116 条规则目录](https://www.maskrail.com/zh-cn/rules/) &nbsp;·&nbsp; [工具对比](https://www.maskrail.com/zh-cn/compare/) &nbsp;·&nbsp; [30 秒隐私验真](https://www.maskrail.com/zh-cn/trust/) &nbsp;·&nbsp; [English](README.md)

</div>

---

## 实机预览

<div align="center">
<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/readme/text-zh.png" alt="MaskRail 文本脱敏工作台" width="420" /><br />
      <sub><b>文本脱敏</b> — 20 组 / 116 条确定性规则，支持点击单条还原</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/readme/image-zh.png" alt="MaskRail 图片打码" width="420" /><br />
      <sub><b>图片打码</b> — 模糊、马赛克、纯黑框，导出自动剥离 EXIF / GPS</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/readme/pdf-zh.png" alt="MaskRail PDF 脱敏" width="420" /><br />
      <sub><b>PDF 脱敏</b> — 逐页栅格重建，彻底销毁底层可选中文本层与元数据</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/readme/rules-zh.png" alt="MaskRail 116 条规则目录" width="420" /><br />
      <sub><b>规则目录</b> — 全局密钥、W3C HAR 1.2 与 7 大地区法定校验</sub>
    </td>
  </tr>
</table>
</div>

---

## 核心优势

- **30 秒可验真的零上传架构** — 全程在本地内存执行（支持离线 PWA 断网运行）。打开浏览器 F12 的 Network 与 Storage 面板，30 秒即可实测确认 0 数据上传、0 本地明文落盘（见[隐私验真页](https://www.maskrail.com/zh-cn/trust/)）。
- **20 组 / 116 条确定性规则 + 官方法定校验算法** — 覆盖主流 AI / 云厂商 / 数据库 / K8s / W3C HAR 1.2 / 敏感 URL Query，以及 **7 大地区 PII**（中国身份证 GB 11643 与统一社会信用代码、美国 SSN、欧盟/英/德/法/西 IBAN·DNI·NIE·NIR、日韩台法定证件、巴西 CPF 与 2026 字母数字 CNPJ），无需下载数百 MB 模型。
- **真正不可逆的视觉打码（告别假黑框）** — 区别于普通预览器仅叠加黑色矩形、底字仍可 `Ctrl+C` 复制的坑，MaskRail 图片导出会像素重编码并剥离 EXIF / GPS / 缩略图；PDF 导出逐页栅格化重建新文件，彻底清除底层文本层与文档元数据。
- **面向 Coding Agent 的按路径 MCP & CLI** — `@maskrail/mcp` 仅按路径在本地扫描与脱敏 UTF-8 文件，只向模型返回命中统计与脱敏后文件路径，原始密钥永不进入 Claude Code、Codex 或 Cursor 上下文。

```txt
脱敏前：
  Authorization: Bearer mr_demo_live_token_998877665544
  DATABASE_URL=postgres://admin:S3cretPass@10.24.0.15:5432/prod
  GET https://api.acme.test/export?api_key=mr_qs_991122334455&page=1
  customer=billing@example.test phone=13800138000

脱敏后：
  Authorization: [REDACTED_AUTHORIZATION_1]
  DATABASE_URL=[REDACTED_DATABASE_URL_1]
  GET https://api.acme.test/export?[REDACTED_QUERY_1]
  customer=b***@example.test phone=138****8000
```

---

## 30 秒快速上手

### 1. 浏览器在线版（免安装，支持离线 PWA）

- **官方完整版（支持 9 语种：简中 / 繁中 / EN / JA / KO / DE / ES / FR / PT-BR）**：**[www.maskrail.com/zh-cn/](https://www.maskrail.com/zh-cn/)**
- **开源最小 Studio（GitHub Pages）**：[seakee.github.io/MaskRail](https://seakee.github.io/MaskRail/)

### 2. CLI 命令行（`@maskrail/cli`）

```bash
# 本地脱敏单个日志、.env、CSV 或 50 MB HAR 抓包文件
npx -y @maskrail/cli redact --in ./incident.log --out ./incident.redacted.log
npx -y @maskrail/cli redact --in ./trace.har --out ./trace.clean.har --max-bytes 52428800

# 按地区规则批量脱敏目录（默认向 stdout 输出 JSON 摘要，永不回显原始密钥）
npx -y @maskrail/cli redact --dir ./logs --out-dir ./logs-redacted --region CN

# CI / 提交前泄密拦截（命中即非零退出）
npx -y @maskrail/cli scan --dir ./artifacts --min-risk medium --fail-on-findings
```

### 3. MCP Server（`@maskrail/mcp`）

Official MCP Registry ID：**`io.github.seakee/maskrail`** · Glama：**[glama.ai/mcp/servers/seakee/MaskRail](https://glama.ai/mcp/servers/seakee/MaskRail)**

```json
{
  "mcpServers": {
    "maskrail": {
      "command": "npx",
      "args": ["-y", "@maskrail/mcp"],
      "env": {
        "MASKRAIL_ALLOWED_ROOTS": "/path/to/your/workspace"
      }
    }
  }
}
```

提供 5 个按路径操作的本地工具：`scan_file`、`redact_file`、`scan_directory`、`redact_directory`、`list_rule_packs`。详见 [`packages/mcp/README.md`](packages/mcp/README.md)。

### 4. Agent Skill 与 TypeScript SDK

```bash
# 为 Claude Code、Codex、Cursor 等安装本地脱敏 Skill
npx skills add seakee/MaskRail
```

```ts
import { redactText, scanText } from '@maskrail/core'
import { getRulesForLocale } from '@maskrail/rules'

const rawText = 'Authorization: Bearer mr_demo_token_1234567890'
const rules = getRulesForLocale('zh-CN')
const findings = scanText(rawText, rules)
const { output } = redactText(rawText, findings)
```

---

## 内置规则与 npm 包

- **13 组全局安全规则（93 条）**：`general`（Authorization/Cookie、JWT、PEM/SSH、URL 敏感 Query、邮箱、IP、路径）、`ai-api`、`ai-tools`、`github`、`dev-saas`、`cloud`、`payments`、`docker`、`kubernetes`、`nginx`、`env`、`web`（含 W3C HAR 1.2 键值对与 Cookie）、`webhook`。
- **7 组地区 PII 规则（23 条，按语种或 `--region` 自动加载）**：`china`（身份证、手机号、护照、统一社会信用代码）、`pii-us`、`pii-eu-uk`（IBAN、UK NINO、欧盟 VAT、德/法/西法定号）、`pii-jp`（My Number 总务省 Mod-11、法人番号国税厅 Mod-9）、`pii-kr`、`pii-tw`、`pii-latam`（巴西 CPF / CNPJ 含 2026 字母数字新制）。
- 可在 **[www.maskrail.com/zh-cn/rules/](https://www.maskrail.com/zh-cn/rules/)** 在线检索全部 116 条规则，或在 **[www.maskrail.com/zh-cn/compare/](https://www.maskrail.com/zh-cn/compare/)** 查看与 Microsoft Presidio、Gitleaks/TruffleHog、Adobe Acrobat Pro 的客观对比。

| 包名 | 职责 | npm |
| --- | --- | --- |
| `@maskrail/core` | 零依赖文本扫描、重叠消解与类型化占位符脱敏引擎 | [`@maskrail/core`](https://www.npmjs.com/package/@maskrail/core) |
| `@maskrail/rules` | 20 组 / 116 条内置规则与各地区法定校验算法 | [`@maskrail/rules`](https://www.npmjs.com/package/@maskrail/rules) |
| `@maskrail/local-files` | 带目录白名单与体积上限的本地 UTF-8 文件读写层 | [`@maskrail/local-files`](https://www.npmjs.com/package/@maskrail/local-files) |
| `@maskrail/cli` | 终端与 CI 流水线单文件 / 目录 / 标准输入脱敏 CLI | [`@maskrail/cli`](https://www.npmjs.com/package/@maskrail/cli) |
| `@maskrail/mcp` | 面向 Coding Agent 的按路径 stdio MCP Server（`io.github.seakee/maskrail`） | [`@maskrail/mcp`](https://www.npmjs.com/package/@maskrail/mcp) |
| `@maskrail/image-redactor-core` | 纯 TS 像素级图片打码引擎（模糊、马赛克、纯黑框、剥离 EXIF） | [`@maskrail/image-redactor-core`](https://www.npmjs.com/package/@maskrail/image-redactor-core) |
| `@maskrail/pdf-redactor-core` | 纯 TS PDF 坐标映射与逐页栅格重建引擎（销毁文本层与元数据） | [`@maskrail/pdf-redactor-core`](https://www.npmjs.com/package/@maskrail/pdf-redactor-core) |

---

<details>
<summary><b>本地开发、自部署与目录结构</b></summary>

环境要求：**Node.js `>= 20`** 与 **`pnpm`**（锁定 `11.5.2`）。

```bash
pnpm install
pnpm dev              # 启动本地开源 Studio
pnpm check            # 类型检查 + Vitest + 文档门禁 + Studio 与文档站构建
pnpm test:e2e         # Playwright 端到端测试（Studio）
```

自部署到子路径（如 GitHub Pages）：

```bash
VITE_BASE_PATH=/MaskRail/ pnpm build
cp apps/studio/dist/index.html apps/studio/dist/404.html
```

通过 Docker 运行非 root 只读 MCP Server（多阶段 `node:24-alpine`）：

```bash
docker build -t maskrail-mcp .
docker run --rm -i --network=none --read-only \
  -v /path/to/workspace:/workspace \
  -e MASKRAIL_ALLOWED_ROOTS=/workspace \
  maskrail-mcp
```

- `packages/` — 7 个可发布 npm 包（`core`、`rules`、`local-files`、`cli`、`mcp`、`image-redactor-core`、`pdf-redactor-core`）
- `apps/studio/` — 开源最小浏览器工作台
- `apps/docs/` + `docs/` — 中英文文档源，部署至 [doc.maskrail.com](https://doc.maskrail.com/zh-CN/)
- `skills/maskrail-local-redaction/` — 可复用 Agent Skill

</details>

---

## 作者更多开源作品

持续打磨面向开发者与 AI 工作流的本地优先基础设施工具：

<table>
  <tr>
    <td width="204" align="center" valign="middle">
      <a href="https://github.com/cpamp-hq/cpamp">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/cpamp-hq/cpamp/main/logo-white.svg">
          <img src="https://raw.githubusercontent.com/cpamp-hq/cpamp/main/logo.svg" alt="CPAMP" width="164">
        </picture>
      </a>
    </td>
    <td valign="middle">
      <p><strong><a href="https://github.com/cpamp-hq/cpamp">CPAMP</a></strong> · <code>MIT</code> · <a href="https://github.com/cpamp-hq/cpamp">GitHub</a> · <a href="https://cpamp.seakee.dev/">官网</a> · <a href="https://cpamp-docs.seakee.dev/">文档</a></p>
      <p>自托管 CLIProxyAPI（CPA）管理与可观测性仪表盘，提供实时请求监控、用量与成本分析、配额调度与凭证自动化。<strong>CPAMP</strong> 负责管理与排查 AI 网关，<strong>MaskRail</strong> 负责在把报错日志、配置或截图发给 AI 或社区求助前完成纯本地零上传脱敏。</p>
    </td>
  </tr>
</table>

---

## 安全、隐私与协议

- **安全、隐私与贡献**：请勿在公开 Issue 中粘贴未脱敏的生产密钥。详见 [隐私说明](PRIVACY.zh-CN.md)、[安全政策](SECURITY.zh-CN.md)、[贡献指南](CONTRIBUTING.zh-CN.md) 与 [商标说明](TRADEMARK.zh-CN.md)。
- **开源协议**：[GNU Affero General Public License v3.0 (AGPL-3.0-only)](LICENSE)。商业授权咨询请联系 `seakee@maskrail.com`。
