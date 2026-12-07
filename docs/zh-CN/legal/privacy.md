# 隐私政策

MaskRail 的设计目标是：敏感内容在离开你的机器前就完成清理。

## 哪些内容留在本地

- 文本输入在浏览器中处理，或由本地 CLI/MCP 文件工具处理。
- 原始文本输入不会写入 `localStorage`。
- Studio 会为敏感文本输入关闭拼写检查、自动纠正和自动大写。
- CLI 和 MCP 响应返回路径、计数、风险和规则摘要，不返回原始命中值。

应用和本地工具不会上传文件内容。

## 账号与访问分析

MaskRail 不需要账号。

MaskRail 开源版默认不集成访问分析。若后续按需引入统计，仅限于页面浏览量或功能使用频次等非内容事件，严禁采集用户日志、文件内容、脱敏结果或任何输入文本。

## 浏览器缓存

service worker 只缓存来自同一源的静态应用资源。它不缓存用户日志或生成的脱敏输出。

浏览器扩展仍可能读取页面内容。处理真实敏感文本前，应审查已安装扩展，并确认浏览器未启用会外发输入的增强型拼写检查。

## 如何验证

1. 打开浏览器 DevTools。
2. 打开 Network 面板。
3. 加载 MaskRail Studio。
4. 使用 Log Sanitizer 和 Rule Tester。
5. 确认没有请求发送用户内容。

JavaScript assets、service worker 和缓存的静态应用外壳会从同一静态部署源加载。

## 本地文件工作流

使用 MaskRail CLI 或 MCP 处理本地文件路径：

```bash
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
```

本地脱敏后再检查脱敏输出文件。
