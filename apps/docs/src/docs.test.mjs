import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildDocs, rewriteMarkdownDocLinks } from './build.mjs'
import docsWorker, {
  SECURITY_HEADERS,
  buildDiscoveryLinkHeader,
  prefersMarkdown,
  resolveMarkdownAssetPath,
} from './worker.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REAL_DOCS_DIR = resolve(__dirname, '../../../docs')
const CANONICAL_SKILL_SOURCE = resolve(
  __dirname,
  '../../../skills/maskrail-local-redaction/SKILL.md',
)
const ASSETS_HEADERS_PATH = resolve(__dirname, 'assets/_headers')
const DOCS_ORIGIN = 'https://doc.maskrail.com'

function parseHeadersRuleBlock(text, rule) {
  const lines = text.split(/\r?\n/)
  const headers = new Map()
  let inRule = false
  for (const line of lines) {
    if (line === rule) {
      inRule = true
      continue
    }
    if (!inRule) continue
    if (line.trim() === '') break
    if (!/^\s/.test(line)) break
    const trimmed = line.trim()
    const colonIdx = trimmed.indexOf(':')
    if (colonIdx === -1) continue
    headers.set(trimmed.slice(0, colonIdx).trim(), trimmed.slice(colonIdx + 1).trim())
  }
  return headers
}

/**
 * Minimal static-asset stand-in for `env.ASSETS` that serves a built `dist`
 * directory with Cloudflare's implicit `/path/ -> /path/index.html` resolution.
 */
function createAssetFetcher(distDir) {
  return {
    async fetch(input) {
      const request = input instanceof Request ? input : new Request(input)
      const url = new URL(request.url)
      const relPath = decodeURIComponent(url.pathname)
        .replace(/^\/+/, '')
        .replace(/\/+$/, '')
      const candidates = []
      if (relPath === '') {
        candidates.push('index.html')
      } else {
        candidates.push(relPath)
        candidates.push(join(relPath, 'index.html'))
      }
      for (const candidate of candidates) {
        const filePath = join(distDir, candidate)
        if (existsSync(filePath) && !existsSync(join(filePath, 'index.html'))) {
          const body = request.method === 'HEAD' ? null : readFileSync(filePath)
          const contentType = candidate.endsWith('.html')
            ? 'text/html; charset=utf-8'
            : candidate.endsWith('.md')
              ? 'text/markdown; charset=utf-8'
              : 'text/plain; charset=utf-8'
          const responseHeaders = { 'Content-Type': contentType }
          if (candidate.startsWith('__md/') || candidate.startsWith('__md\\')) {
            responseHeaders['X-Robots-Tag'] = 'noindex'
          }
          return new Response(body, { status: 200, headers: responseHeaders })
        }
      }
      const notFound = join(distDir, '404.html')
      const body =
        request.method === 'HEAD'
          ? null
          : existsSync(notFound)
            ? readFileSync(notFound)
            : '404 Not Found'
      return new Response(body, {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    },
  }
}

function makeAssetRequest(pathname, headers = {}, method = 'GET') {
  return new Request(`${DOCS_ORIGIN}${pathname}`, { method, headers })
}

function assertSecurityHeadersAndVary(response) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(response.headers.get(name), value, `expected ${name} header`)
  }
  const varyTokens = (response.headers.get('vary') ?? '')
    .split(',')
    .map((token) => token.trim().toLowerCase())
  assert.ok(varyTokens.includes('accept'), 'expected Vary to include Accept')
}

test('builds all bilingual docs pages, search index, sitemap, headers and 404 cleanly', async () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'maskrail-docs-out-'))
  try {
    const stats = await buildDocs({ docsDir: REAL_DOCS_DIR, outDir: tmpOut })
    assert.equal(stats.pageCount, 38)
    assert.equal(stats.searchEntries, 38)
    assert.equal(stats.sitemapCount, 38)
    assert.equal(stats.markdownMirrorsCount, 39)
    assert.equal(stats.agentSkillsCount, 2)

    assert.equal(existsSync(join(tmpOut, 'index.html')), true)
    assert.equal(existsSync(join(tmpOut, '404.html')), true)
    assert.equal(existsSync(join(tmpOut, 'robots.txt')), true)
    assert.equal(
      readFileSync(join(tmpOut, 'robots.txt'), 'utf8'),
      'User-agent: *\nContent-Signal: ai-train=yes, search=yes, ai-input=yes\nAllow: /\n\nSitemap: https://doc.maskrail.com/sitemap.xml\n',
    )
    assert.equal(existsSync(join(tmpOut, 'sitemap.xml')), true)
    assert.equal(existsSync(join(tmpOut, '_headers')), true)
    assert.equal(existsSync(join(tmpOut, 'en/product/capabilities/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'en/tools/image-redactor/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/tools/image-redactor/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'en/tools/pdf-redactor/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/tools/pdf-redactor/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/tools/cli/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'en/tools/agent-skill/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/tools/agent-skill/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'en/tools/agent-setup/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/tools/agent-setup/index.html')), true)
    assert.equal(existsSync(join(tmpOut, 'agent-setup.md')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/agent-setup.md')), true)
    const plainEn = readFileSync(join(tmpOut, 'agent-setup.md'), 'utf8')
    const plainZh = readFileSync(join(tmpOut, 'zh-CN/agent-setup.md'), 'utf8')
    assert.match(plainEn, /https:\/\/doc\.maskrail\.com\/en\/tools\/mcp\//)
    assert.doesNotMatch(plainEn, /\]\(\.\/[a-z0-9-]+\.md\)/)
    assert.match(plainZh, /https:\/\/doc\.maskrail\.com\/zh-CN\/tools\/mcp\//)
    assert.doesNotMatch(plainZh, /\]\(\.\/[a-z0-9-]+\.md\)/)
    const headers = readFileSync(join(tmpOut, '_headers'), 'utf8')
    assert.doesNotMatch(headers, /^\/\*\.md$/m)
    assert.match(headers, /^\/agent-setup\.md$/m)
    assert.match(headers, /^\/zh-CN\/agent-setup\.md$/m)
    assert.match(headers, /^\/llms\.txt$/m)
    assert.match(headers, /^\/llms-full\.txt$/m)
    assert.match(headers, /^\/zh-CN\/llms-full\.txt$/m)
    assert.match(headers, /X-Robots-Tag:\s*noindex/)
    assert.match(headers, /^\/ff3c445dfed489415f64a446ff1d7adf\.txt$/m)
    assert.match(headers, /^\/__md\/\*$/m)
    const mirrorHeaderBlock = parseHeadersRuleBlock(headers, '/__md/*')
    assert.equal(mirrorHeaderBlock.get('Content-Type'), 'text/markdown; charset=utf-8')
    assert.equal(mirrorHeaderBlock.get('X-Robots-Tag'), 'noindex')
    assert.equal(
      readFileSync(join(tmpOut, 'ff3c445dfed489415f64a446ff1d7adf.txt'), 'utf8').trim(),
      'ff3c445dfed489415f64a446ff1d7adf',
    )

    // Verify llmstxt.org endpoints & clean link rewriting
    assert.equal(existsSync(join(tmpOut, 'llms.txt')), true)
    assert.equal(existsSync(join(tmpOut, 'llms-full.txt')), true)
    assert.equal(existsSync(join(tmpOut, 'zh-CN/llms-full.txt')), true)
    const llmsTxt = readFileSync(join(tmpOut, 'llms.txt'), 'utf8')
    const llmsFullEn = readFileSync(join(tmpOut, 'llms-full.txt'), 'utf8')
    const llmsFullZh = readFileSync(join(tmpOut, 'zh-CN/llms-full.txt'), 'utf8')
    assert.match(llmsTxt, /^# MaskRail Documentation/m)
    assert.match(llmsTxt, /https:\/\/doc\.maskrail\.com\/llms-full\.txt/)
    assert.match(llmsTxt, /https:\/\/doc\.maskrail\.com\/zh-CN\/llms-full\.txt/)
    assert.match(llmsTxt, /## Optional/)
    assert.match(llmsFullEn, /Canonical URL: https:\/\/doc\.maskrail\.com\/en\/tools\/mcp\//)
    assert.doesNotMatch(llmsFullEn, /\]\(\.\/[a-z0-9-]+\.md\)/)
    assert.doesNotMatch(llmsFullEn, /<!--[\s\S]*?-->/)
    assert.match(llmsFullZh, /Canonical URL: https:\/\/doc\.maskrail\.com\/zh-CN\/tools\/mcp\//)
    assert.doesNotMatch(llmsFullZh, /\]\(\.\/[a-z0-9-]+\.md\)/)
    assert.doesNotMatch(llmsFullZh, /<!--[\s\S]*?-->/)

    // Verify RFC v0.2.0 Agent Skills Discovery directory
    const skillsIndexPath = join(tmpOut, '.well-known/agent-skills/index.json')
    assert.equal(existsSync(skillsIndexPath), true)
    const skillsIndex = JSON.parse(readFileSync(skillsIndexPath, 'utf8'))
    assert.equal(
      skillsIndex.$schema,
      'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
    )
    const skillNames = skillsIndex.skills.map((skill) => skill.name)
    assert.deepEqual(skillNames, ['maskrail-agent-setup', 'maskrail-local-redaction'])
    for (const skill of skillsIndex.skills) {
      assert.match(skill.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      assert.equal(skill.type, 'skill-md')
      assert.equal(typeof skill.description, 'string')
      assert.ok(skill.description.trim().length > 0)
      assert.equal(skill.url, `/.well-known/agent-skills/${skill.name}/SKILL.md`)
      const skillFilePath = join(tmpOut, skill.url)
      assert.equal(existsSync(skillFilePath), true)
      const skillBytes = readFileSync(skillFilePath)
      const expectedDigest = `sha256:${createHash('sha256').update(skillBytes).digest('hex')}`
      assert.equal(skill.digest, expectedDigest)
    }
    const agentSetupSkill = readFileSync(
      join(tmpOut, '.well-known/agent-skills/maskrail-agent-setup/SKILL.md'),
      'utf8',
    )
    assert.match(agentSetupSkill, /^---\nname: maskrail-agent-setup\ndescription: .+\n---\n\n/)
    assert.doesNotMatch(agentSetupSkill, /\]\(\.\/[a-z0-9-]+\.md\)/)
    assert.equal(
      Buffer.compare(
        readFileSync(join(tmpOut, '.well-known/agent-skills/maskrail-local-redaction/SKILL.md')),
        readFileSync(CANONICAL_SKILL_SOURCE),
      ),
      0,
    )
    assert.match(headers, /^\/\.well-known\/agent-skills\/index\.json$/m)
    assert.match(headers, /^\/\.well-known\/agent-skills\/\*\/SKILL\.md$/m)

    // Verify home page omits degenerate 1-item BreadcrumbList, exposes rel="describedby", and preserves dark theme init
    const enHomeHtml = readFileSync(join(tmpOut, 'en/index.html'), 'utf8')
    assert.match(enHomeHtml, /<link rel="describedby" type="text\/plain" href="https:\/\/doc\.maskrail\.com\/llms\.txt" \/>/)
    assert.doesNotMatch(enHomeHtml, /"@type":"BreadcrumbList"/)
    assert.match(enHomeHtml, /maskrail-docs-theme/)
    const enSetupHtml = readFileSync(join(tmpOut, 'en/tools/agent-setup/index.html'), 'utf8')
    assert.match(enSetupHtml, /<link rel="alternate" type="text\/markdown" href="https:\/\/doc\.maskrail\.com\/agent-setup\.md" \/>/)
    assert.match(enSetupHtml, /"@type":"BreadcrumbList"/)

    const zhCliHtml = readFileSync(join(tmpOut, 'zh-CN/tools/cli/index.html'), 'utf8')
    assert.match(zhCliHtml, /<link rel="canonical" href="https:\/\/doc\.maskrail\.com\/zh-CN\/tools\/cli\/"/)
    assert.match(zhCliHtml, /hreflang="en" href="https:\/\/doc\.maskrail\.com\/en\/tools\/cli\/"/)
    assert.match(zhCliHtml, /class="code-copy-btn"/)
    assert.match(zhCliHtml, /maskrail-docs-theme/)
    const searchIndex = JSON.parse(readFileSync(join(tmpOut, 'search-index.json'), 'utf8'))
    assert.equal(searchIndex.filter((e) => e.locale === 'en').length, 19)
    assert.equal(searchIndex.filter((e) => e.locale === 'zh-CN').length, 19)

    // Verify clean per-page Markdown mirrors and their YAML frontmatter
    const mirrorPaths = [
      'index.md',
      'en/index.md',
      'en/tools/mcp/index.md',
      'zh-CN/tools/cli/index.md',
    ]
    for (const mirrorPath of mirrorPaths) {
      const fullPath = join(tmpOut, '__md', mirrorPath)
      assert.equal(existsSync(fullPath), true, `expected ${mirrorPath} mirror to exist`)
      const content = readFileSync(fullPath, 'utf8')
      assert.match(content, /^---\n/)
      assert.match(content, /^canonical: "https:\/\/doc\.maskrail\.com\//m)
      assert.match(content, /^title: "/m)
      assert.match(content, /^lang: "/m)
      assert.match(content, /https:\/\/doc\.maskrail\.com\//)
      assert.doesNotMatch(content, /\]\(\.\/[^)]*\.md\)/)
      assert.doesNotMatch(content, /<!--[\s\S]*?-->/)
    }
  } finally {
    rmSync(tmpOut, { recursive: true, force: true })
  }
})

test('Docs Gate rejects relative links that escape docs root or target missing files', async () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'maskrail-docs-gate-'))
  const tmpDocs = join(tmpRoot, 'docs')
  const tmpOut = join(tmpRoot, 'dist')
  try {
    cpSync(REAL_DOCS_DIR, tmpDocs, { recursive: true })
    writeFileSync(
      join(tmpDocs, 'en/legal/license.md'),
      '# License\n\nEscaped [root](../../../LICENSE).\n',
      'utf8',
    )
    await assert.rejects(
      () => buildDocs({ docsDir: tmpDocs, outDir: tmpOut }),
      /escapes docs root/,
    )

    writeFileSync(
      join(tmpDocs, 'en/legal/license.md'),
      '# License\n\nBroken [missing](./does-not-exist.md).\n',
      'utf8',
    )
    await assert.rejects(
      () => buildDocs({ docsDir: tmpDocs, outDir: tmpOut }),
      /broken relative link/,
    )
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true })
  }
})

test('rewriteMarkdownDocLinks uses marked lexer for titles, queries, nested fences, indented code, HTML comments, and list defs', () => {
  const src = join(REAL_DOCS_DIR, 'en/tools/agent-setup.md')
  const input = [
    'See [MCP](mcp.md?ref=1#exposed-tools \'MCP Title\'), [CLI](./cli.md (CLI Title)), [Privacy](../product/privacy-model.md), and [Skill][sk].',
    'Escaped \\[not-a-link](./mcp.md) and inline code `[ignored](./mcp.md)` stay untouched.',
    '<!-- [commented](./mcp.md) -->',
    '',
    '    [indented-code](./mcp.md)',
    '',
    '- List item with 4-space indented fence and reference def:',
    '    ```markdown',
    '    [nested-fenced](./mcp.md)',
    '    ```',
    '  [list-ref]: ./cli.md "CLI Ref"',
    '  Use [CLI ref][list-ref].',
    '',
    '[sk]: ./agent-skill.md \'Skill Ref\'',
  ].join('\n')

  const output = rewriteMarkdownDocLinks(input, src, REAL_DOCS_DIR, 'https://doc.maskrail.com')
  assert.match(output, /\[MCP\]\(https:\/\/doc\.maskrail\.com\/en\/tools\/mcp\/\?ref=1#exposed-tools 'MCP Title'\)/)
  assert.match(output, /\[CLI\]\(https:\/\/doc\.maskrail\.com\/en\/tools\/cli\/ \(CLI Title\)\)/)
  assert.match(output, /\[Privacy\]\(https:\/\/doc\.maskrail\.com\/en\/product\/privacy-model\/\)/)
  assert.match(output, /\[sk\]: https:\/\/doc\.maskrail\.com\/en\/tools\/agent-skill\/ 'Skill Ref'/)
  assert.match(output, /\[list-ref\]: https:\/\/doc\.maskrail\.com\/en\/tools\/cli\/ "CLI Ref"/)
  assert.match(output, /Escaped \\\[not-a-link\]\(\.\/mcp\.md\)/)
  assert.match(output, /inline code `\[ignored\]\(\.\/mcp\.md\)` stay untouched\./)
  assert.match(output, /<!-- \[commented\]\(\.\/mcp\.md\) -->/)
  assert.match(output, /    \[indented-code\]\(\.\/mcp\.md\)/)
  assert.match(output, /    \[nested-fenced\]\(\.\/mcp\.md\)/)
})

test('rewriteMarkdownDocLinks bundle mode rewrites #fragments, expands reference links, and strips HTML comments outside code', () => {
  const src = join(REAL_DOCS_DIR, 'en/tools/mcp.md')
  const input = [
    '<!-- internal note -->',
    'Jump to [Exposed Tools](#exposed-tools) or [Skill][s].',
    'Keep `<!-- code comment -->` untouched.',
    '',
    '[s]: ./agent-skill.md "Skill Guide"',
  ].join('\n')

  const output = rewriteMarkdownDocLinks(input, src, REAL_DOCS_DIR, 'https://doc.maskrail.com', {
    canonicalDocUrl: 'https://doc.maskrail.com/en/tools/mcp/',
    expandRefLinks: true,
    stripHtmlComments: true,
  })
  assert.doesNotMatch(output, /internal note/)
  assert.match(output, /\[Exposed Tools\]\(https:\/\/doc\.maskrail\.com\/en\/tools\/mcp\/#exposed-tools\)/)
  assert.match(output, /\[Skill\]\(https:\/\/doc\.maskrail\.com\/en\/tools\/agent-skill\/ "Skill Guide"\)/)
  assert.doesNotMatch(output, /^\[s\]:/m)
  assert.match(output, /Keep `<!-- code comment -->` untouched\./)
})

test('escapes < inside JSON-LD blocks on pages whose headings or excerpts contain angle brackets', async () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'maskrail-docs-jsonld-'))
  const tmpDocs = join(tmpRoot, 'docs')
  const tmpOut = join(tmpRoot, 'dist')
  try {
    cpSync(REAL_DOCS_DIR, tmpDocs, { recursive: true })
    const cliPath = join(tmpDocs, 'en/tools/cli.md')
    const orig = readFileSync(cliPath, 'utf8')
    writeFileSync(
      cliPath,
      orig.replace(/^# .+$/m, '# CLI <script> & Redaction'),
      'utf8',
    )
    await buildDocs({ docsDir: tmpDocs, outDir: tmpOut })
    const html = readFileSync(join(tmpOut, 'en/tools/cli/index.html'), 'utf8')
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    assert.ok(match, 'JSON-LD script should exist')
    assert.doesNotMatch(match[1], /<script/i)
    assert.match(match[1], /\\u003cscript/)
    assert.doesNotThrow(() => JSON.parse(match[1]))
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true })
  }
})

test('worker SECURITY_HEADERS matches the _headers /* block verbatim', () => {
  const headerBlock = parseHeadersRuleBlock(readFileSync(ASSETS_HEADERS_PATH, 'utf8'), '/*')
  assert.equal(headerBlock.size, Object.keys(SECURITY_HEADERS).length)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(headerBlock.get(name), value, `mismatched header ${name}`)
  }
})

test('prefersMarkdown follows RFC 9110 explicit media-range quality comparison', () => {
  const cases = [
    ['text/markdown', true],
    ['text/markdown, text/html;q=0.9', true],
    ['text/markdown, text/html', true],
    ['text/markdown;q=0.5, text/html;q=0.5', true],
    ['text/markdown;q=0.3, text/html;q=0.8', false],
    ['text/html, text/markdown;q=0.5', false],
    ['text/html;q=0.9, text/markdown;q=0.95', true],
    ['text/html;q=0, text/markdown;q=0.1', true],
    ['text/markdown;q=0', false],
    ['text/markdown;q=0, text/html;q=0.5', false],
    ['text/html, */*;q=0.8', false],
    ['*/*', false],
    ['text/*', false],
    ['', false],
    [null, false],
    ['text/markdown;q=bogus', false],
    ['text/markdown;q=1.5', false],
    ['text/markdown;q=-0.2', false],
    ['text/markdown;q=1e0', false],
    ['text/markdown;q=0x1', false],
    ['text/markdown;q=+1', false],
    ['text/markdown;q=.5', false],
    ['text/markdown;q=0.12345', false],
    ['text/markdown;q=0.9;q=0.1', false],
    [`text/markdown, ${'a/b,'.repeat(1100)}`, false],
    ['text/markdown;q=0.8, text/html;q=0.2', true],
    ['TEXT/MARKDOWN', true],
    ['text/markdown; charset=utf-8', true],
    ['text/markdown; q=0.7, text/html; q=0.7', true],
  ]
  for (const [header, expected] of cases) {
    assert.equal(prefersMarkdown(header), expected, `Accept: ${header}`)
  }
})

test('resolveMarkdownAssetPath maps documentation routes and rejects unsafe paths', () => {
  assert.equal(resolveMarkdownAssetPath('/'), '/__md/index.md')
  assert.equal(resolveMarkdownAssetPath('/en'), '/__md/en/index.md')
  assert.equal(resolveMarkdownAssetPath('/en/'), '/__md/en/index.md')
  assert.equal(resolveMarkdownAssetPath('/en/tools/mcp'), '/__md/en/tools/mcp/index.md')
  assert.equal(resolveMarkdownAssetPath('/en/tools/mcp/'), '/__md/en/tools/mcp/index.md')
  assert.equal(resolveMarkdownAssetPath('/en/index.html'), '/__md/en/index.md')
  assert.equal(resolveMarkdownAssetPath('/zh-CN/tools/cli/'), '/__md/zh-CN/tools/cli/index.md')

  assert.equal(resolveMarkdownAssetPath('/__md/index.md'), null)
  assert.equal(resolveMarkdownAssetPath('/__md/en/index.md'), null)
  assert.equal(resolveMarkdownAssetPath('/__MD/en/index.md'), null)
  assert.equal(resolveMarkdownAssetPath('/../etc/passwd'), null)
  assert.equal(resolveMarkdownAssetPath('/en/../etc/passwd'), null)
  assert.equal(resolveMarkdownAssetPath('/assets/docs.css'), null)
  assert.equal(resolveMarkdownAssetPath('/favicon.svg'), null)
  assert.equal(resolveMarkdownAssetPath('/en%2F..%2Fetc%2Fpasswd'), null)
  assert.equal(resolveMarkdownAssetPath('/en/tools%2Fmcp/'), null)
  assert.equal(resolveMarkdownAssetPath('/en/%2e%2e/secret'), null)
  assert.equal(resolveMarkdownAssetPath('/en/foo\\bar'), null)
  assert.equal(resolveMarkdownAssetPath('/en/foo%00bar'), null)
  assert.equal(resolveMarkdownAssetPath('/en/foo\nbar'), null)
})

test('buildDiscoveryLinkHeader maps docs paths to llms.txt and locale service-doc entrypoints', () => {
  assert.equal(
    buildDiscoveryLinkHeader('/'),
    '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"',
  )
  assert.equal(
    buildDiscoveryLinkHeader('/en/tools/mcp/'),
    '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"',
  )
  assert.equal(
    buildDiscoveryLinkHeader('/zh-CN/tools/cli/'),
    '</llms.txt>; rel="describedby"; type="text/plain", </zh-CN/>; rel="service-doc"; type="text/html"',
  )
})

test('docsWorker negotiates Markdown mirrors, falls back to HTML, and blocks internal mirror paths', async () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'maskrail-docs-worker-'))
  try {
    await buildDocs({ docsDir: REAL_DOCS_DIR, outDir: tmpOut })
    const env = { ASSETS: createAssetFetcher(tmpOut) }

    // GET / with Accept: text/markdown -> root mirror
    const homeResponse = await docsWorker.fetch(
      makeAssetRequest('/', { Accept: 'text/markdown' }),
      env,
    )
    assert.equal(homeResponse.status, 200)
    assert.equal(homeResponse.headers.get('content-type'), 'text/markdown; charset=utf-8')
    assert.equal(homeResponse.headers.get('content-signal'), 'ai-train=yes, search=yes, ai-input=yes')
    assert.equal(homeResponse.headers.get('cache-control'), 'public, max-age=300')
    assert.match(homeResponse.headers.get('x-markdown-tokens'), /^\d+$/)
    assert.equal(homeResponse.headers.get('x-robots-tag'), null)
    assert.equal(
      homeResponse.headers.get('link'),
      '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"',
    )
    assertSecurityHeadersAndVary(homeResponse)
    const homeBody = await homeResponse.text()
    assert.match(homeBody, /^---\n/)
    assert.match(homeBody, /^canonical: "https:\/\/doc\.maskrail\.com\/"/m)

    // GET /en/tools/mcp/?cb=1 with Accept: text/markdown -> per-page mirror
    const mcpResponse = await docsWorker.fetch(
      makeAssetRequest('/en/tools/mcp/?cb=1', { Accept: 'text/markdown' }),
      env,
    )
    assert.equal(mcpResponse.status, 200)
    assert.equal(mcpResponse.headers.get('content-type'), 'text/markdown; charset=utf-8')
    assert.equal(mcpResponse.headers.get('content-signal'), 'ai-train=yes, search=yes, ai-input=yes')
    assert.match(mcpResponse.headers.get('x-markdown-tokens'), /^\d+$/)
    assert.equal(mcpResponse.headers.get('x-robots-tag'), null)
    assert.equal(
      mcpResponse.headers.get('link'),
      '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"',
    )
    assertSecurityHeadersAndVary(mcpResponse)
    const mcpBody = await mcpResponse.text()
    assert.match(mcpBody, /^canonical: "https:\/\/doc\.maskrail\.com\/en\/tools\/mcp\/"/m)
    assert.match(mcpBody, /https:\/\/doc\.maskrail\.com\/en\/tools\/agent-setup\//)
    assert.doesNotMatch(mcpBody, /\]\(\.\/[^)]*\.md\)/)

    // HEAD with Accept: text/markdown -> empty body but token header intact
    const headResponse = await docsWorker.fetch(
      makeAssetRequest('/en/tools/mcp/', { Accept: 'text/markdown' }, 'HEAD'),
      env,
    )
    assert.equal(headResponse.status, 200)
    assert.equal(headResponse.headers.get('content-type'), 'text/markdown; charset=utf-8')
    assert.match(headResponse.headers.get('x-markdown-tokens'), /^\d+$/)
    assertSecurityHeadersAndVary(headResponse)
    assert.equal(await headResponse.text(), '')

    // GET with Accept: text/html -> untouched HTML asset plus injected headers
    const htmlResponse = await docsWorker.fetch(
      makeAssetRequest('/en/tools/mcp/', { Accept: 'text/html' }),
      env,
    )
    assert.equal(htmlResponse.status, 200)
    assert.match(htmlResponse.headers.get('content-type') ?? '', /text\/html/)
    assert.equal(
      htmlResponse.headers.get('link'),
      '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"',
    )
    assertSecurityHeadersAndVary(htmlResponse)
    assert.match(await htmlResponse.text(), /<html lang="en"/)

    // Localized zh-CN page gets zh-CN service-doc Link header on both HTML and Markdown
    const zhHtmlResponse = await docsWorker.fetch(
      makeAssetRequest('/zh-CN/tools/cli/', { Accept: 'text/html' }),
      env,
    )
    assert.equal(zhHtmlResponse.status, 200)
    assert.equal(
      zhHtmlResponse.headers.get('link'),
      '</llms.txt>; rel="describedby"; type="text/plain", </zh-CN/>; rel="service-doc"; type="text/html"',
    )
    const zhMdResponse = await docsWorker.fetch(
      makeAssetRequest('/zh-CN/tools/cli/', { Accept: 'text/markdown' }),
      env,
    )
    assert.equal(zhMdResponse.status, 200)
    assert.equal(
      zhMdResponse.headers.get('link'),
      '</llms.txt>; rel="describedby"; type="text/plain", </zh-CN/>; rel="service-doc"; type="text/html"',
    )

    // Direct external access to the internal mirror tree -> real 404
    const blockedResponse = await docsWorker.fetch(
      makeAssetRequest('/__md/en/tools/mcp/index.md'),
      env,
    )
    assert.equal(blockedResponse.status, 404)
    assert.equal(blockedResponse.headers.get('link'), null)
    assertSecurityHeadersAndVary(blockedResponse)
    assert.match(await blockedResponse.text(), /Page not found/)
    const blockedTrailingSlash = await docsWorker.fetch(makeAssetRequest('/__MD/'), env)
    assert.equal(blockedTrailingSlash.status, 404)
    assertSecurityHeadersAndVary(blockedTrailingSlash)
    for (const encodedPath of [
      '/%5f%5fmd/en/tools/mcp/index.md',
      '/%255f%255fmd/index.md',
      '/a/..%2f__md/index.md',
      '/__md%5cindex.md',
      '/__md;v=1/index.md',
      '/__md%00/index.md',
    ]) {
      const blockedBypass = await docsWorker.fetch(makeAssetRequest(encodedPath), env)
      assert.equal(blockedBypass.status, 404, `expected 404 for ${encodedPath}`)
      assertSecurityHeadersAndVary(blockedBypass)
    }

    // Non-negotiable methods and unknown routes stay on the HTML asset path
    const postResponse = await docsWorker.fetch(
      makeAssetRequest('/en/tools/mcp/', { Accept: 'text/markdown' }, 'POST'),
      env,
    )
    assert.equal(postResponse.status, 200)
    assert.match(postResponse.headers.get('content-type') ?? '', /text\/html/)
    assertSecurityHeadersAndVary(postResponse)

    const missingResponse = await docsWorker.fetch(
      makeAssetRequest('/en/does-not-exist/', { Accept: 'text/markdown' }),
      env,
    )
    assert.equal(missingResponse.status, 404)
    assert.match(missingResponse.headers.get('content-type') ?? '', /text\/html/)
    assert.equal(missingResponse.headers.get('link'), null)
    assertSecurityHeadersAndVary(missingResponse)
  } finally {
    rmSync(tmpOut, { recursive: true, force: true })
  }
})
