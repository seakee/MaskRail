# 规则编写

MaskRail 的每条规则都是 TypeScript 对象，并按规则包分组。

## 规则格式

```ts
export type RedactionRule = {
  id: string
  name: string
  description: string
  risk: 'high' | 'medium' | 'low'
  category: string
  pattern: RegExp
  placeholder: string
  priority?: number
  validate?: (value: string, input: string, match: RegExpExecArray) => boolean
  replace?: (value: string, index: number) => string
  preserve?: 'none' | 'partial' | 'structure'
  examples?: string[]
}
```

## 规则包格式

```ts
export type RulePack = {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  rules: RedactionRule[]
  examples: string[]
}
```

## 内置规则包

- `general`：常见请求头、访问令牌、私钥块、电子邮箱、IP 地址、本地文件路径、账号 ID、域名、时间戳与版本号。
- `ai-api`：OpenAI 兼容接口、Anthropic、Gemini 与 OpenRouter 密钥。
- `ai-tools`：Claude Code、Codex、MCP 及 AI 研发工具日志中的令牌与会话标识。
- `github`：GitHub 个人访问令牌与细粒度令牌格式。
- `cloud`：AWS、Azure、Google 服务账号、Cloudflare 及 S3 相关凭据。
- `payments`：Stripe 密钥以及通过 Luhn 校验的支付卡号。
- `docker`：容器与服务端日志中常见的数据库与 Redis 连接地址。
- `kubernetes`：Kubernetes Secret 资源清单与 kubeconfig 凭据。
- `nginx`：Nginx 及反向代理请求日志中的敏感参数与转发头。
- `env`：`.env` 与 Shell 风格的敏感配置赋值行。
- `web`：OAuth、会话令牌、Sentry DSN 及回调地址。
- `webhook`：通用 Webhook 地址与主流协作机器人令牌。
- `china`：中国大陆手机号与居民身份证号。

## 风险等级

- `high`：密钥凭据、访问令牌、Cookie、私钥块、数据库连接地址、Webhook 地址。
- `medium`：个人身份信息、网络地址、本机文件路径、含敏感参数的私有链接。
- `low`：可能暴露环境指纹的低敏感元数据（如时间戳、版本号、域名）。

## 命名与设计规范

- 规则 `id` 采用小写 kebab-case 命名。
- 规则 `name` 使用清晰直观的可读名称。
- `category` 使用明确分类，如 `credential`、`identity`、`network`、`system` 或 `metadata`。
- 仅当特定厂商规则需要优先于同风险等级的通用规则时设置 `priority`。
- 对需要二次校验的候选模式使用 `validate`，例如支付卡号的 Luhn 算法校验。
- 当规则需要保留上下文结构时使用 `replace`，例如仅对键值赋值的右侧敏感值进行脱敏。

## 示例规范

每条规则都应提供合成的无害测试示例。严禁使用真实令牌，即使该令牌已过期或吊销。

推荐：

```txt
Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890
```

不要使用：

```txt
Authorization: Bearer real-production-token
```

## 测试

纯引擎测试放在 `packages/core/src/*.test.ts`。内置规则和替换集成测试放在 `packages/rules/src/*.test.ts`。

至少测试：

- 应该匹配的值。
- 重复值使用稳定占位符。
- 重叠规则不会破坏输出。
- 脱敏输出不包含启用的高风险原始值。
- 每条新增规则至少包含一个可命中自身正则的合成测试样例。

验证命令：

```bash
pnpm test
pnpm build
```

## 避免过于宽泛的正则

过于宽泛的匹配模式会引入高误报率，并误删有价值的排障上下文。

建议遵循以下原则：

- 优先匹配厂商特定的固定前缀。
- 设置合理的最小字符长度约束。
- 对通用凭据规则锚定明确的敏感字段名。
- 将高置信度规则与低置信度规则分层归类。
- 将宽泛的 YAML/JSON 赋值匹配锚定至明确的敏感字段名。
- 在可通过算法校验降低误报时，优先编写 `validate` 校验函数而非继续放宽正则。

## Pull Request 检查项

- 已提供合成无害示例。
- 已补充对应单元测试。
- 已说明潜在误报风险。
- 未包含任何真实密钥或生产凭据。
- 未引入任何远程内容上传或服务端处理逻辑。
