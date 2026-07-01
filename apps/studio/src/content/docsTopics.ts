export type DocsTopicId = 'overview' | 'getting-started' | 'cli' | 'mcp' | 'rules' | 'github-pages'

type DocsTopicSection = {
  title: string
  body?: string
  bullets?: string[]
  code?: string
}

export type DocsTopic = {
  id: DocsTopicId
  path: string
  eyebrow: string
  title: string
  description: string
  sections: DocsTopicSection[]
}

const englishTopics: Record<DocsTopicId, DocsTopic> = {
  overview: {
    id: 'overview',
    path: '/docs',
    eyebrow: 'Official Docs',
    title: 'MaskRail documentation',
    description: 'Build, deploy, and operate MaskRail as a local-first redaction workspace.',
    sections: [
      {
        title: 'What MaskRail ships',
        body: 'MaskRail is a static browser app plus local CLI and MCP tools. The hosted documentation site can also run the browser tools because Studio processing happens in the browser.',
        bullets: ['Studio for log sanitizing and rule testing.', 'CLI for local text file redaction.', 'MCP for local text-file workflows by path.'],
      },
      {
        title: 'Recommended path',
        bullets: ['Start with the browser tools.', 'Use CLI for repeatable local file redaction.', 'Use MCP with local file paths.', 'Deploy the static site to GitHub Pages when publishing official docs.'],
      },
      {
        title: 'Core privacy rule',
        body: 'Raw sensitive content stays in the browser runtime or local files. File-path tools return paths, counts, and summaries instead of raw matched values.',
      },
    ],
  },
  'getting-started': {
    id: 'getting-started',
    path: '/docs/getting-started',
    eyebrow: 'Getting Started',
    title: 'Run MaskRail locally',
    description: 'Install dependencies, start Studio, and verify that content is processed locally.',
    sections: [
      {
        title: 'Requirements',
        bullets: ['Node.js 22 or newer.', 'Corepack enabled.', 'pnpm from the repository packageManager field.'],
      },
      {
        title: 'Start Studio',
        code: `corepack enable
pnpm install
pnpm dev`,
      },
      {
        title: 'Build and test',
        code: `pnpm test
pnpm lint
pnpm build`,
      },
      {
        title: 'Verify local processing',
        bullets: ['Open browser DevTools.', 'Use the Network tab while scanning logs and testing rules.', 'Confirm requests only load same-origin static assets.'],
      },
    ],
  },
  cli: {
    id: 'cli',
    path: '/docs/cli',
    eyebrow: 'CLI',
    title: 'Local file redaction from the shell',
    description: 'Use the CLI when you need repeatable redaction for local logs, support bundles, or CI artifacts.',
    sections: [
      {
        title: 'Commands',
        code: `pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs`,
      },
      {
        title: 'Privacy contract',
        bullets: ['The CLI reads raw content from local files.', 'Redacted output is written to a local output path.', 'Terminal output contains counts and summaries, not raw matched values.'],
      },
      {
        title: 'Rule packs',
        code: `pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --packs general,ai-api,github`,
      },
    ],
  },
  mcp: {
    id: 'mcp',
    path: '/docs/mcp',
    eyebrow: 'MCP',
    title: 'Local file tools',
    description: 'MaskRail MCP exposes file-path tools for local UTF-8 text-file scanning and redaction.',
    sections: [
      {
        title: 'Available tools',
        bullets: ['scan_file: scan a UTF-8 text file and return counts.', 'redact_file: write a sanitized output file and return metadata.', 'list_rule_packs: list built-in packs.'],
      },
      {
        title: 'Start the server',
        code: `pnpm mcp`,
      },
      {
        title: 'Optional path restriction',
        body: 'Restrict MCP file access to one or more roots when running it in a local tool environment.',
        code: `MASKRAIL_ALLOWED_ROOTS="/Users/me/project:/tmp/maskrail" pnpm mcp`,
      },
      {
        title: 'Usage guidance',
        body: 'Pass file paths to local tools and review sanitized outputs after redaction.',
      },
    ],
  },
  rules: {
    id: 'rules',
    path: '/docs/rules',
    eyebrow: 'Rules',
    title: 'Rule packs and authoring',
    description: 'Understand built-in coverage and the shape of a safe redaction rule.',
    sections: [
      {
        title: 'Built-in coverage',
        bullets: ['General headers, JWTs, cookies, private keys, emails, IPs, paths, domains, timestamps, and versions.', 'AI API, GitHub, cloud, payments, Docker, Kubernetes, Nginx, ENV, Web, Webhook, and China-specific formats.', 'Luhn validation is used for payment card candidates.'],
      },
      {
        title: 'Rule shape',
        code: `export type RedactionRule = {
  id: string
  name: string
  risk: 'high' | 'medium' | 'low'
  category: string
  pattern: RegExp
  placeholder: string
  priority?: number
  validate?: (value: string, input: string, match: RegExpExecArray) => boolean
  replace?: (value: string, index: number) => string
}`,
      },
      {
        title: 'Contribution checks',
        bullets: ['Use fake examples only.', 'Avoid broad regexes when provider-specific prefixes exist.', 'Add tests proving high-risk originals do not survive redaction.'],
      },
    ],
  },
  'github-pages': {
    id: 'github-pages',
    path: '/docs/github-pages',
    eyebrow: 'GitHub Pages',
    title: 'Publish the official documentation site',
    description: 'Deploy the Vite static build to GitHub Pages with GitHub Actions.',
    sections: [
      {
        title: 'Repository settings',
        bullets: ['Open Settings -> Pages.', 'Set Build and deployment source to GitHub Actions.', 'Push to the default branch to trigger the workflow.'],
      },
      {
        title: 'Project site base path',
        body: 'For a repository Pages URL such as https://OWNER.github.io/REPO/, build with the repository name as the Vite base path.',
        code: `VITE_BASE_PATH=/<repo-name>/ pnpm build`,
      },
      {
        title: 'SPA fallback',
        body: 'The workflow copies index.html to 404.html so deep links such as /docs/github-pages can load the React router on GitHub Pages.',
      },
      {
        title: 'Custom domain',
        body: 'When publishing at a custom root domain, build with VITE_BASE_PATH=/ and add a CNAME file to the Pages artifact.',
      },
    ],
  },
}

const chineseTopics: Record<DocsTopicId, DocsTopic> = {
  overview: {
    id: 'overview',
    path: '/docs',
    eyebrow: '官方文档',
    title: 'MaskRail 文档',
    description: '构建、部署并运行本地优先的 MaskRail 脱敏工作台。',
    sections: [
      {
        title: 'MaskRail 包含什么',
        body: 'MaskRail 是一个静态浏览器应用，同时提供本地 CLI 和 MCP 工具。官方文档站也可以直接承载浏览器工具，因为 Studio 的处理都在浏览器内完成。',
        bullets: ['Studio：日志脱敏和规则测试。', 'CLI：面向本地文本文件的脱敏命令。', 'MCP：基于路径的本地文本文件工作流。'],
      },
      {
        title: '推荐路径',
        bullets: ['先使用浏览器工具。', '需要可重复处理时使用 CLI。', '使用 MCP 时传入本地文件路径。', '发布官方文档时部署静态站到 GitHub Pages。'],
      },
      {
        title: '核心隐私规则',
        body: '原始敏感内容只保留在浏览器运行时或本地文件中。文件路径工具只返回路径、计数和摘要，不返回原始命中值。',
      },
    ],
  },
  'getting-started': {
    id: 'getting-started',
    path: '/docs/getting-started',
    eyebrow: '快速开始',
    title: '本地运行 MaskRail',
    description: '安装依赖、启动 Studio，并验证内容只在本地处理。',
    sections: [
      {
        title: '环境要求',
        bullets: ['Node.js 22 或更高版本。', '启用 Corepack。', '使用仓库 packageManager 指定的 pnpm。'],
      },
      {
        title: '启动 Studio',
        code: `corepack enable
pnpm install
pnpm dev`,
      },
      {
        title: '构建与测试',
        code: `pnpm test
pnpm lint
pnpm build`,
      },
      {
        title: '验证本地处理',
        bullets: ['打开浏览器 DevTools。', '在 Network 面板中使用日志脱敏和规则测试。', '确认请求只加载同源静态资源。'],
      },
    ],
  },
  cli: {
    id: 'cli',
    path: '/docs/cli',
    eyebrow: 'CLI',
    title: '从命令行脱敏本地文件',
    description: '当你需要重复处理本地日志、支持包或 CI 产物时使用 CLI。',
    sections: [
      {
        title: '命令',
        code: `pnpm cli -- scan --in ./server.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log
pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --overwrite
pnpm cli -- rule-packs`,
      },
      {
        title: '隐私契约',
        bullets: ['CLI 从本地文件读取原始内容。', '脱敏结果写入本地输出路径。', '终端输出只包含计数和摘要，不包含原始命中值。'],
      },
      {
        title: '规则包',
        code: `pnpm cli -- redact --in ./server.log --out ./server.sanitized.log --packs general,ai-api,github`,
      },
    ],
  },
  mcp: {
    id: 'mcp',
    path: '/docs/mcp',
    eyebrow: 'MCP',
    title: '本地文件工具',
    description: 'MaskRail MCP 暴露文件路径工具，用于本地 UTF-8 文本文件扫描和脱敏。',
    sections: [
      {
        title: '可用工具',
        bullets: ['scan_file：扫描 UTF-8 文本文件并返回计数。', 'redact_file：写入脱敏输出文件并返回元数据。', 'list_rule_packs：列出内置规则包。'],
      },
      {
        title: '启动服务',
        code: `pnpm mcp`,
      },
      {
        title: '可选路径限制',
        body: '在本地工具环境中运行 MCP 时，可限制其只能访问一个或多个根目录。',
        code: `MASKRAIL_ALLOWED_ROOTS="/Users/me/project:/tmp/maskrail" pnpm mcp`,
      },
      {
        title: '使用建议',
        body: '把文件路径传给本地工具，并在脱敏后查看脱敏输出。',
      },
    ],
  },
  rules: {
    id: 'rules',
    path: '/docs/rules',
    eyebrow: '规则',
    title: '规则包与规则编写',
    description: '了解内置覆盖范围，以及安全脱敏规则的结构。',
    sections: [
      {
        title: '内置覆盖范围',
        bullets: ['通用 headers、JWT、Cookie、私钥、邮箱、IP、路径、域名、时间戳和版本。', 'AI API、GitHub、云服务、支付、Docker、Kubernetes、Nginx、ENV、Web、Webhook 和中国格式。', '银行卡候选值使用 Luhn 校验。'],
      },
      {
        title: '规则结构',
        code: `export type RedactionRule = {
  id: string
  name: string
  risk: 'high' | 'medium' | 'low'
  category: string
  pattern: RegExp
  placeholder: string
  priority?: number
  validate?: (value: string, input: string, match: RegExpExecArray) => boolean
  replace?: (value: string, index: number) => string
}`,
      },
      {
        title: '贡献检查',
        bullets: ['只能使用假示例。', '存在供应商前缀时避免宽泛正则。', '补测试证明高风险原值不会在脱敏后保留。'],
      },
    ],
  },
  'github-pages': {
    id: 'github-pages',
    path: '/docs/github-pages',
    eyebrow: 'GitHub Pages',
    title: '发布官方文档站',
    description: '使用 GitHub Actions 将 Vite 静态构建部署到 GitHub Pages。',
    sections: [
      {
        title: '仓库设置',
        bullets: ['进入 Settings -> Pages。', '将 Build and deployment source 设置为 GitHub Actions。', '推送到默认分支后触发 workflow。'],
      },
      {
        title: '项目站点 base path',
        body: '如果 Pages URL 是 https://OWNER.github.io/REPO/，构建时要把仓库名设置为 Vite base path。',
        code: `VITE_BASE_PATH=/<repo-name>/ pnpm build`,
      },
      {
        title: 'SPA fallback',
        body: 'workflow 会把 index.html 复制为 404.html，让 /docs/github-pages 这类深层链接也能在 GitHub Pages 上加载 React router。',
      },
      {
        title: '自定义域名',
        body: '如果发布到自定义根域名，使用 VITE_BASE_PATH=/ 构建，并把 CNAME 文件加入 Pages artifact。',
      },
    ],
  },
}

export const docsTopicOrder: DocsTopicId[] = ['overview', 'getting-started', 'cli', 'mcp', 'rules', 'github-pages']

export const relatedDocsLinks: Record<DocsTopicId, DocsTopicId[]> = {
  overview: ['getting-started', 'github-pages', 'rules'],
  'getting-started': ['cli', 'mcp', 'github-pages'],
  cli: ['mcp', 'rules', 'getting-started'],
  mcp: ['cli', 'rules', 'getting-started'],
  rules: ['cli', 'mcp', 'github-pages'],
  'github-pages': ['getting-started', 'overview', 'rules'],
}

export function getDocsTopics(locale: string) {
  return locale === 'zh-CN' ? chineseTopics : englishTopics
}
