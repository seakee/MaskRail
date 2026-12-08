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
export type RulePackScope = 'global' | 'regional'

export type RulePack = {
  id: string
  name: string
  description: string
  defaultEnabled: boolean
  scope?: RulePackScope
  regions?: string[]
  locales?: string[]
  rules: RedactionRule[]
  examples: string[]
}
```

## 内置规则包

- **全球通用规则包（13 组）**：`general`、`ai-api`、`ai-tools`、`github`、`dev-saas`、`cloud`、`payments`、`docker`、`kubernetes`、`nginx`、`env`、`web`、`webhook`。
- **区域化 PII 规则包（7 组）**：`china`（`CN` / `zh-CN`）、`pii-us`（`US` / `en-US`、`en`）、`pii-eu-uk`（`EU`、`UK` / `en-GB`、`en`、`de`、`fr`、`es`、`pt` 等）、`pii-jp`（`JP` / `ja`）、`pii-kr`（`KR` / `ko`）、`pii-tw`（`TW` / `zh-Hant`、`zh-TW`、`zh-HK`、`zh-MO`）、`pii-latam`（`BR` / `pt-BR`）。

完整 20 组规则包 / 113 条规则清单及语言区域默认适配规则见 [规则覆盖](./rule-coverage.md)。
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
