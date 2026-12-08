import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildDocs, rewriteMarkdownDocLinks } from './build.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REAL_DOCS_DIR = resolve(__dirname, '../../../docs')

test('builds all bilingual docs pages, search index, sitemap, headers and 404 cleanly', async () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'maskrail-docs-out-'))
  try {
    const stats = await buildDocs({ docsDir: REAL_DOCS_DIR, outDir: tmpOut })
    assert.equal(stats.pageCount, 38)
    assert.equal(stats.searchEntries, 38)
    assert.equal(stats.sitemapCount, 38)

    assert.equal(existsSync(join(tmpOut, 'index.html')), true)
    assert.equal(existsSync(join(tmpOut, '404.html')), true)
    assert.equal(existsSync(join(tmpOut, 'robots.txt')), true)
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
    assert.match(headers, /X-Robots-Tag:\s*noindex/)
    const zhCliHtml = readFileSync(join(tmpOut, 'zh-CN/tools/cli/index.html'), 'utf8')
    assert.match(zhCliHtml, /<link rel="canonical" href="https:\/\/doc\.maskrail\.com\/zh-CN\/tools\/cli\/"/)
    assert.match(zhCliHtml, /hreflang="en" href="https:\/\/doc\.maskrail\.com\/en\/tools\/cli\/"/)
    assert.match(zhCliHtml, /class="code-copy-btn"/)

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
