import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildDocs } from './build.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REAL_DOCS_DIR = resolve(__dirname, '../../../docs')

test('builds all bilingual docs pages, search index, sitemap, headers and 404 cleanly', async () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'maskrail-docs-out-'))
  try {
    const stats = await buildDocs({ docsDir: REAL_DOCS_DIR, outDir: tmpOut })
    assert.equal(stats.pageCount, 36)
    assert.equal(stats.searchEntries, 36)
    assert.equal(stats.sitemapCount, 36)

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
    const zhCliHtml = readFileSync(join(tmpOut, 'zh-CN/tools/cli/index.html'), 'utf8')
    assert.match(zhCliHtml, /<link rel="canonical" href="https:\/\/doc\.maskrail\.com\/zh-CN\/tools\/cli\/"/)
    assert.match(zhCliHtml, /hreflang="en" href="https:\/\/doc\.maskrail\.com\/en\/tools\/cli\/"/)
    assert.match(zhCliHtml, /class="code-copy-btn"/)

    const searchIndex = JSON.parse(readFileSync(join(tmpOut, 'search-index.json'), 'utf8'))
    assert.equal(searchIndex.filter((e) => e.locale === 'en').length, 18)
    assert.equal(searchIndex.filter((e) => e.locale === 'zh-CN').length, 18)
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
