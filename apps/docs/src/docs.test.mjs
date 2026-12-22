import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildDocs, rewriteMarkdownDocLinks } from './build.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REAL_DOCS_DIR = resolve(__dirname, '../../../docs')
const CANONICAL_SKILL_SOURCE = resolve(
  __dirname,
  '../../../skills/maskrail-local-redaction/SKILL.md',
)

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

test('builds all bilingual docs pages, search index, sitemap, headers and 404 cleanly', async () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'maskrail-docs-out-'))
  try {
    const stats = await buildDocs({ docsDir: REAL_DOCS_DIR, outDir: tmpOut })
    assert.equal(stats.pageCount, 38)
    assert.equal(stats.searchEntries, 38)
    assert.equal(stats.sitemapCount, 38)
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
    for (const [routePath, expectedLink] of [
      ['/', '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"'],
      ['/en/', '</llms.txt>; rel="describedby"; type="text/plain", </en/>; rel="service-doc"; type="text/html"'],
      ['/zh-CN/', '</llms.txt>; rel="describedby"; type="text/plain", </zh-CN/>; rel="service-doc"; type="text/html"'],
    ]) {
      const linkBlock = parseHeadersRuleBlock(headers, routePath)
      assert.equal(linkBlock.get('Link'), expectedLink, `Link header mismatch for ${routePath}`)
    }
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

