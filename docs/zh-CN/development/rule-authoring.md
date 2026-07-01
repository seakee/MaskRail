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

- `general`：常见 header、token、私钥、邮箱、IP、文件路径、账号 ID、域名、时间戳和版本号。
- `ai-api`：OpenAI 兼容、Anthropic、Gemini 和 OpenRouter key。
- `ai-tools`：Claude Code、Codex、MCP 和 AI 开发工具日志值。
- `github`：GitHub token 格式。
- `cloud`：AWS、Azure、Google service account、Cloudflare 和 S3 相关值。
- `payments`：Stripe key 和通过 Luhn 校验的支付卡号。
- `docker`：容器日志中常见的数据库和 Redis URL。
- `kubernetes`：Kubernetes Secret manifest 和 kubeconfig 凭据。
- `nginx`：Nginx 和反向代理请求日志值。
- `env`：`.env` 和 shell 风格秘密赋值。
- `web`：OAuth、session 和 callback URL 值。
- `webhook`：通用 webhook URL 和 bot token。
- `china`：中国本地格式。

## 风险等级

- `high`：凭据、token、cookie、私钥、数据库 URL、webhook URL。
- `medium`：身份、网络、本地路径、私有 URL。
- `low`：可能帮助识别环境指纹的元数据。

## 命名

- 使用小写 kebab-case ID。
- 使用清晰的人类可读名称。
- 使用具体分类，例如 `credential`、`identity`、`network`、`system` 或 `metadata`。
- 仅当供应商专用规则需要击败同风险等级的宽泛规则时使用 `priority`。
- 对需要额外校验的宽泛候选模式使用 `validate`，例如支付卡号的 Luhn 校验。
- 当规则需要保留结构时使用 `replace`，例如只掩码赋值右侧。

## 示例

每条规则都应该包含假值示例。不要使用真实 token，即使它已经过期或撤销。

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
- 每条新规则至少有一个假示例能匹配自身 pattern。

运行：

```bash
pnpm test
pnpm build
```

## 避免宽泛正则

过宽的 pattern 会产生误报，并移除有用的诊断上下文。

优先：

- 使用供应商专用前缀。
- 要求最小长度。
- 对通用秘密字段名添加锚点。
- 区分高置信规则和低置信规则。
- 将宽泛 YAML/JSON 赋值规则锚定到敏感字段名。
- 当格式校验可以降低误报时，优先使用 validator 函数，而不是继续放宽正则。

## Pull Request 检查项

- 包含假示例。
- 包含测试。
- 说明误报风险。
- 不包含真实秘密。
- 不添加远程内容处理。
