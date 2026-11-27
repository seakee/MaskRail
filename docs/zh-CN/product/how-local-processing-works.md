# 本地处理机制

MaskRail 提供本地优先的浏览器工具和文件路径工具。它们都围绕同一个目标设计：让原始内容尽量留在用户本地。

## 文本

Log Sanitizer 使用 TypeScript 规则包在内存中扫描文本。脱敏发生在当前浏览器标签页中。原始日志不会写入 `localStorage`。

CLI 和 MCP 使用同一套引擎，但通过本地文件路径工作，并返回摘要而不是原始命中。

## 网络请求

MaskRail 不会把日志、文本文件内容或生成的脱敏输出发送到服务器。

静态资源和 service worker 可能从同一部署源加载。

## 离线缓存

生产构建会生成带版本的 service worker 预缓存清单，缓存主 bundle、全部页面 chunk 和同源静态资源。首次在线加载完成后，应用可以离线刷新并打开已发布路由。MaskRail 不会把用户内容存入 Cache Storage。
