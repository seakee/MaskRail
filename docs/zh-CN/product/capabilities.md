# 功能能力

MaskRail 为开发日志、配置片段、请求报文、排障截图、本地 PDF 与本地文本文件提供本地优先的脱敏能力。本文说明各组件的适用场景与输出边界。

## 快速了解

| 需求 | 使用 | 得到什么 |
| --- | --- | --- |
| 分享前清理文本 | Log Sanitizer、CLI、MCP、Rule Tester | 脱敏文本、掩码预览和摘要计数 |
| 分享前遮挡截图敏感区 | Image Redactor（浏览器本地） | 黑框 / 马赛克 / 模糊覆盖且剥离 EXIF 的脱敏图片 |
| 分享前遮挡 PDF 敏感页区 | PDF Redactor（浏览器本地） | 逐页栅格重建的干净 PDF（无原文本层与元数据） |
| 检查或扩展检测规则 | Rule Tester 和规则文档 | 规则包结果、示例和脱敏预览 |
| 在自动化流程里使用 MaskRail | CLI 和 MCP | 基于本地文件路径的安全工作流 |
| 避免助手接触原始内容 | MCP 工具 | 基于路径和脱敏输出的工作流 |

## 文本脱敏

文本脱敏能力在 Studio、CLI、MCP 和 Rule Tester 之间共享。

- `packages/core` 负责扫描文本、处理重叠命中、创建稳定占位符，并应用启用的脱敏。
- `packages/rules` 提供内置规则包和规则专用替换逻辑。

默认规则覆盖研发排障中常见的敏感泄露模式：API 密钥、Bearer 令牌、JWT、Cookie、Authorization 请求头、私钥块、GitHub 令牌、AI 服务密钥、云服务凭据、Stripe 密钥、Webhook 地址、数据库连接串、Redis 连接串、电子邮箱、IP 地址、本地文件路径、账号 ID、域名、时间戳、版本号、疑似银行卡号以及中国大陆手机号与居民身份证号。

相同的敏感值在同一篇输出中会映射为稳定一致的占位符，既保持日志上下文可读，又不保留原始敏感信息。当多条规则匹配重叠时，MaskRail 优先保留风险等级更高、特征更具体的规则命中。

## 公共 npm 核心包

`@maskrail/core`、`@maskrail/rules`、`@maskrail/image-redactor-core` 与 `@maskrail/pdf-redactor-core` 均以 `AGPL-3.0-only` 开源并面向公共 npm 发布，可直接集成到内部排障脚本、日志流水线或浏览器工具中：

```bash
pnpm add @maskrail/core @maskrail/rules @maskrail/image-redactor-core @maskrail/pdf-redactor-core
```

`@maskrail/core`、`@maskrail/rules` 与 `@maskrail/image-redactor-core` 零外部运行依赖；`@maskrail/pdf-redactor-core` 仅依赖轻量纯 JS 库 `pdf-lib` 与 `@maskrail/image-redactor-core`，均提供完整 TypeScript 类型声明。

## 浏览器工具

### Log Sanitizer

Log Sanitizer 适用于粘贴的日志、报错堆栈、配置文件、请求报文与排障片段，也支持导入不超过 5 MiB 的本地 UTF-8 纯文本文件。用户可按需启停规则包、核对命中项、单独开关每处脱敏结果、预览输出，并导出为纯文本或 Markdown。

原始文本仅停留在当前浏览器标签页内存中，导出文件通过浏览器本地下载接口生成。

### Image Redactor（图片打码）

Image Redactor 支持在浏览器本地导入 PNG、JPEG、WebP 截图（或直接按 `Ctrl/Cmd+V` 粘贴），通过手动拖拽画框应用纯黑实心框、马赛克或 3 轮盒式模糊，支持撤销/重做，并从干净 Canvas 重新编码导出（自动剥离 EXIF、GPS 与未打码的内嵌缩略图）。详细安全模型见 [图片打码](../tools/image-redactor.md)。

### PDF Redactor（PDF 脱敏）

PDF Redactor 支持在浏览器本地导入未加密 PDF（上限 `30 MiB` / `40 页`），逐页手动拖拽纯黑实心框遮挡敏感区域，导出时逐页渲染并写入全新空白 PDF，移除原始文本层、隐藏图层、注释、附件与文档元数据。详细安全边界见 [PDF 脱敏](../tools/pdf-redactor.md)。

### Rule Tester

Rule Tester 用于核验与调试检测行为，可在浏览器本地查看内置规则包、示例文本、命中明细与脱敏结果预览。

## 本地自动化

### CLI

当你想从 shell、本地脚本或 CI 中执行脱敏时，使用 CLI：

```bash
pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs
```

CLI 读取本地 UTF-8 文件，写入脱敏输出，并打印 JSON 摘要。它拒绝覆盖输入文件，且只有显式允许 overwrite 时才替换已有输出。

### MCP

当助手需要处理本地文件、但不应看到原始内容时，使用 MCP。服务暴露：

- `scan_file`
- `redact_file`
- `list_rule_packs`

响应包含路径、计数和摘要，不包含原始命中值。需要限制可访问目录时，设置 `MASKRAIL_ALLOWED_ROOTS`。

## 当前限制

- 文本检测基于规则引擎实现，仍存在遗漏部分敏感信息的可能。
- 图片与 PDF 脱敏均仅提供手动视觉打码，不包含 OCR、自动识别或批量队列处理，导出前须人工复查；高风险凭证优先使用纯黑实心框。
- 导出的安全 PDF 为纯图像页，不再保留可复制文本层；单文件限制 `30 MiB` / `40 页`，暂不支持加密 PDF。
- 浏览器文本工具仅接受 UTF-8 纯文本文件；大体积日志应优先使用 CLI 处理。
- CLI 与 MCP 当前面向 UTF-8 纯文本文件，不处理二进制归档或媒体文件。
- 对姓名、住址等泛化个人身份信息保持保守策略，以控制误报率。

## 相关能力边界

当前已开源版本完整覆盖文本/配置脱敏、本地图片视觉打码与本地 PDF 视觉脱敏（逐页栅格重建）。大文件批处理、OCR 自动识别与团队审计链路不属于当前开源 MVP 范围。

## 相关文档

- [项目结构](../development/project-structure.md)
- [规则覆盖](../development/rule-coverage.md)
- [规则编写](../development/rule-authoring.md)
- [图片打码](../tools/image-redactor.md)
- [PDF 脱敏](../tools/pdf-redactor.md)
- [CLI](../tools/cli.md)
- [MCP](../tools/mcp.md)
- [隐私模型](./privacy-model.md)
