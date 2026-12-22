import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'
import { createHighlighter } from 'shiki'
import {
  GITHUB_REPO_URL,
  LOCALES,
  MAIN_APP_URL,
  OPEN_DEMO_URL,
  SIDEBAR,
  SITE_URL,
  slugToUrl,
  UI_TEXT,
} from './nav.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DEFAULT_DOCS_DIR = resolve(__dirname, '../../../docs')
const DEFAULT_SKILLS_DIR = resolve(__dirname, '../../../skills')
const DEFAULT_OUT_DIR = resolve(__dirname, '../dist')
const ASSETS_SRC_DIR = resolve(__dirname, './assets')

const SUPPORTED_SHIKI_LANGS = new Set([
  'bash',
  'sh',
  'shell',
  'ts',
  'tsx',
  'typescript',
  'js',
  'javascript',
  'json',
  'jsonc',
  'toml',
  'yaml',
  'yml',
  'html',
  'css',
  'markdown',
  'md',
])

const BRAND_LOGO_SVG = `<svg class="brand-logo" width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true">
  <rect width="64" height="64" rx="15" fill="#131615" />
  <rect x="14" y="14" width="5.5" height="36" rx="2.75" fill="#F4F5F2" />
  <rect x="25" y="14.5" width="25" height="6.5" rx="3.25" fill="#F4F5F2" />
  <rect x="25" y="28.75" width="7.5" height="6.5" rx="3.25" fill="#F4F5F2" fill-opacity="0.52" />
  <rect x="35.5" y="28" width="15.5" height="8" rx="3.6" fill="#14B8A6" />
  <rect x="25" y="43" width="19" height="6.5" rx="3.25" fill="#F4F5F2" />
</svg>`

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function stripHtmlTags(html) {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

function slugifyHeading(text, usedIds) {
  const plain = stripHtmlTags(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
  const base = plain || 'section'
  const count = usedIds.get(base) ?? 0
  usedIds.set(base, count + 1)
  return count === 0 ? base : `${base}-${count + 1}`
}

function collectMarkdownFiles(dir, rootDir = dir) {
  const results = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full, rootDir))
    } else if (entry.name.endsWith('.md')) {
      results.push(relative(rootDir, full).replace(/\\/g, '/'))
    }
  }
  return results.sort()
}

function fileRelToSlug(relFile) {
  const noExt = relFile.replace(/\.md$/, '')
  if (noExt === 'index') return 'index'
  return noExt
}

function extractPlainExcerpt(markdown) {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, ' ')
  const lines = withoutCode
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length > 0 &&
        !l.startsWith('#') &&
        !l.startsWith('|') &&
        !l.startsWith('```') &&
        !l.startsWith('---'),
    )
  const cleaned = (lines[0] || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_]/g, '')
    .trim()
  if (cleaned.length <= 160) return cleaned
  const slice = cleaned.slice(0, 160)
  const sentenceEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('。'))
  if (sentenceEnd >= 60) {
    return slice.slice(0, sentenceEnd + 1).trim()
  }
  const wordEnd = slice.lastIndexOf(' ')
  return `${(wordEnd >= 80 ? slice.slice(0, wordEnd) : slice).trim()}…`
}

function extractSearchBody(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*`|_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2400)
}

function resolveDocLink(rawHref, sourceFile, docsRoot) {
  if (!rawHref) return { href: '', external: false }
  if (/^(https?:|mailto:)/i.test(rawHref)) {
    return { href: rawHref, external: true }
  }
  if (rawHref.startsWith('#')) {
    return { href: rawHref, external: false }
  }

  const [pathAndQuery, hashPart] = rawHref.split('#')
  const [pathPart, queryPart] = pathAndQuery.split('?')
  const suffix = `${queryPart ? `?${queryPart}` : ''}${hashPart ? `#${hashPart}` : ''}`

  const targetAbs = resolve(dirname(sourceFile), pathPart || '.')
  const normalizedRoot = docsRoot.endsWith('/') ? docsRoot : `${docsRoot}/`
  if (targetAbs !== docsRoot && !targetAbs.startsWith(normalizedRoot)) {
    throw new Error(
      `Docs Gate failed: link "${rawHref}" in "${relative(docsRoot, sourceFile)}" escapes docs root.`,
    )
  }

  let resolvedMd = null
  if (existsSync(targetAbs)) {
    const stat = statSync(targetAbs)
    if (stat.isDirectory()) {
      const idx = join(targetAbs, 'index.md')
      if (existsSync(idx)) resolvedMd = idx
    } else if (targetAbs.endsWith('.md')) {
      resolvedMd = targetAbs
    } else {
      const relAsset = relative(docsRoot, targetAbs).replace(/\\/g, '/')
      return { href: `/${relAsset}${suffix}`, external: false }
    }
  } else if (existsSync(`${targetAbs}.md`)) {
    resolvedMd = `${targetAbs}.md`
  }

  if (!resolvedMd) {
    throw new Error(
      `Docs Gate failed: broken relative link "${rawHref}" in "${relative(docsRoot, sourceFile)}".`,
    )
  }

  const relFromRoot = relative(docsRoot, resolvedMd).replace(/\\/g, '/')
  if (relFromRoot === 'index.md') {
    return { href: `/${suffix}`, external: false }
  }

  const [locale, ...rest] = relFromRoot.split('/')
  if (!LOCALES.includes(locale)) {
    throw new Error(
      `Docs Gate failed: link "${rawHref}" in "${relative(docsRoot, sourceFile)}" targets unsupported locale "${locale}".`,
    )
  }
  const slug = fileRelToSlug(rest.join('/'))
  return { href: `${slugToUrl(locale, slug)}${suffix}`, external: false }
}

function replaceInlineLinkTarget(rawLink, nextHref) {
  // Find the last balanced `](...)` segment starting from the closing `)` at the end of rawLink.
  if (!rawLink.endsWith(')')) return rawLink
  let depth = 0
  let openParenIdx = -1
  for (let i = rawLink.length - 1; i >= 0; i -= 1) {
    const ch = rawLink[i]
    // Skip escaped delimiters such as `\)` or `\(`
    let slashes = 0
    for (let j = i - 1; j >= 0 && rawLink[j] === '\\'; j -= 1) slashes += 1
    if (slashes % 2 === 1) continue
    if (ch === ')') {
      depth += 1
    } else if (ch === '(') {
      depth -= 1
      if (depth === 0) {
        openParenIdx = i
        break
      }
    }
  }
  if (openParenIdx <= 0 || rawLink[openParenIdx - 1] !== ']') return rawLink

  const inner = rawLink.slice(openParenIdx + 1, -1)
  const leadingWsMatch = inner.match(/^\s*/)
  const leadingWs = leadingWsMatch ? leadingWsMatch[0] : ''
  const rest = inner.slice(leadingWs.length)

  let destEnd = 0
  let wrapped = false
  if (rest.startsWith('<')) {
    wrapped = true
    const closeAngle = rest.indexOf('>')
    if (closeAngle === -1) return rawLink
    destEnd = closeAngle + 1
  } else {
    let parenDepth = 0
    while (destEnd < rest.length) {
      const ch = rest[destEnd]
      if (ch === '\\' && destEnd + 1 < rest.length) {
        destEnd += 2
        continue
      }
      if (/\s/.test(ch) && parenDepth === 0) break
      if (ch === '(') parenDepth += 1
      else if (ch === ')') {
        if (parenDepth === 0) break
        parenDepth -= 1
      }
      destEnd += 1
    }
  }

  const trailing = rest.slice(destEnd)
  const formatted = wrapped || /\s/.test(nextHref) ? `<${nextHref}>` : nextHref
  return `${rawLink.slice(0, openParenIdx + 1)}${leadingWs}${formatted}${trailing})`
}

function replaceDefTarget(rawDef, nextHref) {
  const colonIdx = rawDef.indexOf(']:')
  if (colonIdx === -1) return rawDef
  const afterColon = rawDef.slice(colonIdx + 2)
  const leadingWsMatch = afterColon.match(/^([ \t]*(?:\n[ \t]*)?)/)
  const leadingWs = leadingWsMatch ? leadingWsMatch[1] : ''
  const rest = afterColon.slice(leadingWs.length)

  let destEnd = 0
  let wrapped = false
  if (rest.startsWith('<')) {
    wrapped = true
    const closeAngle = rest.indexOf('>')
    if (closeAngle === -1) return rawDef
    destEnd = closeAngle + 1
  } else {
    while (destEnd < rest.length && !/\s/.test(rest[destEnd])) destEnd += 1
  }

  const trailing = rest.slice(destEnd)
  const formatted = wrapped || /\s/.test(nextHref) ? `<${nextHref}>` : nextHref
  return `${rawDef.slice(0, colonIdx + 2)}${leadingWs}${formatted}${trailing}`
}

function escapeYamlString(value) {
  const escaped = String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
  return `"${escaped}"`
}

function formatMarkdownFrontmatter({ title, description, canonical, lang, llms }) {
  return [
    '---',
    `title: ${escapeYamlString(title)}`,
    `description: ${escapeYamlString(description)}`,
    `canonical: ${escapeYamlString(canonical)}`,
    `lang: ${escapeYamlString(lang)}`,
    `llms: ${escapeYamlString(llms)}`,
    '---',
    '',
    '',
  ].join('\n')
}

const AGENT_SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function unquoteYamlScalar(raw) {
  const value = raw.trim()
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      return JSON.parse(value)
    } catch {
      return value.slice(1, -1)
    }
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'")
  }
  return value
}

function parseSkillFrontmatter(markdown, sourcePath) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown)
  if (!match) {
    throw new Error(`Agent Skills build failed: missing YAML frontmatter in "${sourcePath}".`)
  }
  const fields = Object.create(null)
  for (const line of match[1].split(/\r?\n/)) {
    const fieldMatch = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line)
    if (!fieldMatch) continue
    fields[fieldMatch[1]] = unquoteYamlScalar(fieldMatch[2])
  }
  if (!fields.name || !fields.description) {
    throw new Error(
      `Agent Skills build failed: frontmatter in "${sourcePath}" must define "name" and "description".`,
    )
  }
  if (fields.name.length > 64 || !AGENT_SKILL_NAME_RE.test(fields.name)) {
    throw new Error(
      `Agent Skills build failed: invalid skill name "${fields.name}" in "${sourcePath}".`,
    )
  }
  return fields
}

function formatMarkdownTitle(title) {
  if (!title) return ''
  return ` "${String(title).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

export function rewriteMarkdownDocLinks(
  rawMarkdown,
  sourceFile,
  docsRoot,
  siteUrl = SITE_URL,
  options = {},
) {
  const {
    canonicalDocUrl = null,
    expandRefLinks = false,
    stripHtmlComments = false,
  } = options
  const usesCrlf = rawMarkdown.includes('\r\n')
  const normalized = usesCrlf ? rawMarkdown.replace(/\r\n/g, '\n') : rawMarkdown

  const rewriteTarget = (href) => {
    if (!href) return href
    if (href.startsWith('#')) {
      return canonicalDocUrl ? `${canonicalDocUrl}${href}` : href
    }
    if (/^(https?:|mailto:)/i.test(href)) return href
    try {
      const resolved = resolveDocLink(href, sourceFile, docsRoot)
      if (!resolved.external && resolved.href.startsWith('/')) {
        return `${siteUrl}${resolved.href}`
      }
      return resolved.href
    } catch {
      return href
    }
  }

  const rewriteSequentialChildren = (raw, children) => {
    if (!children || children.length === 0) return raw
    let out = ''
    let cursor = 0
    for (const child of children) {
      if (!child || typeof child.raw !== 'string' || child.raw.length === 0) continue
      const idx = raw.indexOf(child.raw, cursor)
      if (idx === -1) continue
      const nextChild = rewriteToken(child)
      out += raw.slice(cursor, idx) + nextChild
      cursor = idx + child.raw.length
    }
    out += raw.slice(cursor)
    return out
  }

  const rewriteToken = (token) => {
    if (!token || typeof token.raw !== 'string') return ''
    if (token.type === 'code' || token.type === 'codespan') {
      return token.raw
    }
    if (token.type === 'html') {
      return stripHtmlComments ? token.raw.replace(/<!--[\s\S]*?-->/g, '') : token.raw
    }
    if (token.type === 'def') {
      if (expandRefLinks) return ''
      const nextHref = rewriteTarget(token.href)
      return nextHref === token.href ? token.raw : replaceDefTarget(token.raw, nextHref)
    }
    if (token.type === 'link' || token.type === 'image') {
      let raw = token.raw
      if (token.tokens && token.tokens.length > 0) {
        raw = rewriteSequentialChildren(raw, token.tokens)
      }
      const nextHref = rewriteTarget(token.href)
      // Autolinks do not end with `)` or `]`; reference links end with `]`.
      if (expandRefLinks && !raw.endsWith(')') && raw.endsWith(']')) {
        const isImage = token.type === 'image'
        const innerLabel =
          token.tokens && token.tokens.length > 0
            ? rewriteSequentialChildren(token.text || '', token.tokens)
            : token.text || ''
        const formattedHref = /\s/.test(nextHref) ? `<${nextHref}>` : nextHref
        return `${isImage ? '!' : ''}[${innerLabel}](${formattedHref}${formatMarkdownTitle(token.title)})`
      }
      if (nextHref !== token.href && raw.endsWith(')')) {
        raw = replaceInlineLinkTarget(raw, nextHref)
      }
      return raw
    }
    if (token.type === 'list') {
      return rewriteSequentialChildren(token.raw, token.items)
    }
    if (token.type === 'table') {
      const cellChildren = [
        ...(token.header || []).flatMap((cell) => cell.tokens || []),
        ...(token.rows || []).flatMap((row) => row.flatMap((cell) => cell.tokens || [])),
      ]
      return rewriteSequentialChildren(token.raw, cellChildren)
    }
    if (token.tokens && token.tokens.length > 0) {
      return rewriteSequentialChildren(token.raw, token.tokens)
    }
    return token.raw
  }

  const md = new Marked({ gfm: true, breaks: false })
  const tokens = md.lexer(normalized)
  let rewritten = rewriteSequentialChildren(normalized, tokens)
  if (expandRefLinks || stripHtmlComments) {
    rewritten = rewritten.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
  }
  return usesCrlf ? rewritten.replace(/\n/g, '\r\n') : rewritten
}

function themeInitScript() {
  return `<script>
(() => {
  try {
    const saved = window.localStorage.getItem('maskrail-docs-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch {
    document.documentElement.dataset.theme = 'light';
  }
})();
</script>`
}

function renderDocPage({
  locale,
  slug,
  sectionTitle,
  title,
  description,
  contentHtml,
  headings,
  prevPage,
  nextPage,
  sourceRelPath,
  siteUrl,
}) {
  const ui = UI_TEXT[locale]
  const otherLocale = locale === 'zh-CN' ? 'en' : 'zh-CN'
  const canonicalUrl = `${siteUrl}${slugToUrl(locale, slug)}`
  const enUrl = `${siteUrl}${slugToUrl('en', slug)}`
  const zhUrl = `${siteUrl}${slugToUrl('zh-CN', slug)}`
  const switchLangHref = slugToUrl(otherLocale, slug)
  const fullTitle = slug === 'index' ? ui.siteTitle : `${title} — ${ui.siteTitle}`

  const jsonLdGraph = [
    {
      '@type': 'WebPage',
      name: fullTitle,
      url: canonicalUrl,
      inLanguage: ui.langAttr,
      description,
      isPartOf: {
        '@type': 'WebSite',
        name: ui.siteTitle,
        url: `${siteUrl}/${locale}/`,
      },
    },
    ...(slug === 'index'
      ? []
      : [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: ui.siteTitle,
                item: `${siteUrl}/${locale}/`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: title,
                item: canonicalUrl,
              },
            ],
          },
        ]),
  ]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': jsonLdGraph,
  }

  const markdownTwinHref =
    slug === 'tools/agent-setup'
      ? `${siteUrl}${locale === 'zh-CN' ? '/zh-CN/agent-setup.md' : '/agent-setup.md'}`
      : null

  const sidebarHtml = SIDEBAR[locale]
    .map(
      (group) => `
      <div class="nav-group">
        <p class="nav-group-title">${escapeHtml(group.title)}</p>
        <ul class="nav-group-list">
          ${group.items
            .map((item) => {
              const href = slugToUrl(locale, item.slug)
              const active = item.slug === slug ? ' aria-current="page"' : ''
              return `<li><a class="nav-item-link" href="${escapeHtml(href)}"${active}>${escapeHtml(item.label)}</a></li>`
            })
            .join('\n')}
        </ul>
      </div>`,
    )
    .join('\n')

  const tocHtml =
    headings.length > 0
      ? `<aside class="docs-toc" aria-label="${escapeHtml(ui.tocTitle)}">
          <p class="toc-title">${escapeHtml(ui.tocTitle)}</p>
          <ul class="toc-list">
            ${headings
              .map(
                (h) =>
                  `<li><a class="toc-link depth-${h.depth}" href="#${encodeURIComponent(h.id)}">${escapeHtml(h.text)}</a></li>`,
              )
              .join('\n')}
          </ul>
        </aside>`
      : `<aside class="docs-toc" aria-hidden="true"></aside>`

  const pagerHtml =
    prevPage || nextPage
      ? `<nav class="pager-grid" aria-label="Pagination">
          ${
            prevPage
              ? `<a class="pager-card is-prev" href="${escapeHtml(prevPage.url)}">
                  <span class="pager-dir">← ${escapeHtml(ui.prevLabel)}</span>
                  <span class="pager-title">${escapeHtml(prevPage.label)}</span>
                </a>`
              : ''
          }
          ${
            nextPage
              ? `<a class="pager-card is-next" href="${escapeHtml(nextPage.url)}">
                  <span class="pager-dir">${escapeHtml(ui.nextLabel)} →</span>
                  <span class="pager-title">${escapeHtml(nextPage.label)}</span>
                </a>`
              : ''
          }
        </nav>`
      : ''

  const breadcrumbHtml =
    slug === 'index'
      ? ''
      : `<nav class="docs-breadcrumb" aria-label="Breadcrumb">
          <a href="${escapeHtml(slugToUrl(locale, 'index'))}">${escapeHtml(ui.siteTitle)}</a>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(sectionTitle)}</span>
        </nav>`

  return `<!doctype html>
<html lang="${escapeHtml(ui.langAttr)}" data-locale="${escapeHtml(locale)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(fullTitle)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#0f1212" media="(prefers-color-scheme: dark)" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />
    <link rel="alternate" hreflang="zh-CN" href="${escapeHtml(zhUrl)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(enUrl)}" />
    <link rel="describedby" type="text/plain" href="${escapeHtml(siteUrl)}/llms.txt" />
    ${markdownTwinHref ? `<link rel="alternate" type="text/markdown" href="${escapeHtml(markdownTwinHref)}" />` : ''}
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="MaskRail Docs" />
    <meta property="og:locale" content="${locale === 'zh-CN' ? 'zh_CN' : 'en_US'}" />
    <meta property="og:title" content="${escapeHtml(fullTitle)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${escapeHtml(fullTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
    <link rel="stylesheet" href="/assets/docs.css" />
    ${themeInitScript()}
  </head>
  <body>
    <a class="skip-link" href="#main-content">${escapeHtml(ui.skipToContent)}</a>

    <header class="docs-header">
      <div class="header-inner">
        <div class="header-left">
          <button
            id="mobile-menu-toggle"
            class="mobile-menu-btn"
            type="button"
            aria-expanded="false"
            aria-controls="docs-sidebar"
          >
            ${escapeHtml(ui.menuBtn)}
          </button>
          <a class="brand-link" href="${escapeHtml(slugToUrl(locale, 'index'))}">
            ${BRAND_LOGO_SVG}
            <span class="brand-name">MaskRail</span>
            <span class="brand-tag">${escapeHtml(ui.brandTag)}</span>
          </a>
        </div>

        <div class="header-center">
          <button id="search-trigger" class="search-trigger" type="button">
            <span>${escapeHtml(ui.searchBtn)}…</span>
            <span class="search-kbd">⌘K</span>
          </button>
        </div>

        <div class="header-right">
          <nav class="header-ext-nav" aria-label="External links">
            <a class="header-link" href="${MAIN_APP_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(ui.navLinks.workbench)}</a>
            <a class="header-link" href="${OPEN_DEMO_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(ui.navLinks.demo)}</a>
            <a class="header-link" href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(ui.navLinks.github)}</a>
          </nav>
          <button id="theme-toggle" class="chrome-btn" type="button" aria-label="${escapeHtml(ui.themeToggleAria)}">☾</button>
          <a class="chrome-btn" href="${escapeHtml(switchLangHref)}" data-save-lang="${escapeHtml(ui.switchLangTarget)}">${escapeHtml(ui.switchLangLabel)}</a>
        </div>
      </div>
    </header>

    <div id="sidebar-scrim" class="sidebar-scrim" data-open="false"></div>

    <div class="docs-shell">
      <aside id="docs-sidebar" class="docs-sidebar" data-open="false" aria-label="Documentation navigation">
        ${sidebarHtml}
      </aside>

      <main id="main-content" class="docs-main">
        <article class="docs-article">
          ${breadcrumbHtml}
          <div class="prose">
            ${contentHtml}
          </div>

          <div class="article-meta-bar">
            <a
              href="${GITHUB_REPO_URL}/blob/main/docs/${escapeHtml(sourceRelPath)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              ${escapeHtml(ui.editOnGitHub)} →
            </a>
            <span>AGPL-3.0-only</span>
          </div>

          ${pagerHtml}

          <footer class="docs-footer">
            ${escapeHtml(ui.footerNote)}
          </footer>
        </article>
      </main>

      ${tocHtml}
    </div>

    <div id="search-backdrop" class="search-backdrop" data-open="false" data-empty-text="${escapeHtml(ui.searchEmpty)}">
      <div class="search-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(ui.searchBtn)}">
        <div class="search-input-wrap">
          <input
            id="search-input"
            class="search-input"
            type="search"
            placeholder="${escapeHtml(ui.searchPlaceholder)}"
            spellcheck="false"
            autocorrect="off"
            autocapitalize="off"
            autocomplete="off"
          />
          <span class="search-kbd">Esc</span>
        </div>
        <div id="search-results" class="search-results"></div>
        <div class="search-foot">${escapeHtml(ui.searchHint)}</div>
      </div>
    </div>

    <script src="/assets/docs.js" defer></script>
  </body>
</html>
`
}

function renderGatewayHtml(siteUrl) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>MaskRail Documentation</title>
    <meta name="description" content="${escapeHtml(UI_TEXT.en.homeDescription)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="canonical" href="${escapeHtml(siteUrl)}/en/" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(siteUrl)}/en/" />
    <link rel="alternate" hreflang="zh-CN" href="${escapeHtml(siteUrl)}/zh-CN/" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(siteUrl)}/en/" />
    <link rel="describedby" type="text/plain" href="${escapeHtml(siteUrl)}/llms.txt" />
    <link rel="stylesheet" href="/assets/docs.css" />
    <script>
      (() => {
        try {
          const ua = navigator.userAgent || '';
          const isBot = /bot|crawl|spider|slurp|bingpreview|mediapartners|facebookexternalhit|twitterbot|linkedinbot|discordbot|slackbot|googleother|google-extended|claude-user|claude-searchbot|perplexity-user|mistralai-user|meta-externalagent|meta-externalfetcher/i.test(ua);
          if (!isBot) {
            const saved = window.localStorage.getItem('maskrail-docs-lang');
            const primary = ((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase();
            const target = saved === 'zh-CN' || saved === 'en' ? '/' + saved + '/' : (primary.startsWith('zh') ? '/zh-CN/' : '/en/');
            window.location.replace(target + window.location.search + window.location.hash);
            return;
          }
        } catch {}
      })();
    </script>
    ${themeInitScript()}
  </head>
  <body>
    <main class="center-shell">
      <div class="center-card">
        <a class="brand-link" href="/en/">
          ${BRAND_LOGO_SVG}
          <span class="brand-name">MaskRail</span>
          <span class="brand-tag">Docs</span>
        </a>
        <h1>MaskRail Documentation / 开源文档</h1>
        <p>Select your preferred documentation language. / 请选择阅读语言。</p>
        <div class="lang-btn-row">
          <a class="lang-btn is-primary" href="/en/" data-save-lang="en">English Documentation →</a>
          <a class="lang-btn" href="/zh-CN/" data-save-lang="zh-CN">简体中文文档 →</a>
        </div>
      </div>
    </main>
    <script src="/assets/docs.js" defer></script>
  </body>
</html>
`
}

function renderNotFoundHtml() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>404 — MaskRail Docs</title>
    <meta name="robots" content="noindex, nofollow" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="stylesheet" href="/assets/docs.css" />
    ${themeInitScript()}
  </head>
  <body>
    <main class="center-shell">
      <div class="center-card">
        <span class="brand-tag">404</span>
        <h1>Page not found / 页面不存在</h1>
        <p>The requested documentation path does not exist. / 你访问的文档路径不存在。</p>
        <div class="lang-btn-row">
          <a class="lang-btn is-primary" href="/en/">English Docs</a>
          <a class="lang-btn" href="/zh-CN/">简体中文文档</a>
        </div>
      </div>
    </main>
  </body>
</html>
`
}

export async function buildDocs({
  docsDir = DEFAULT_DOCS_DIR,
  skillsDir,
  outDir = DEFAULT_OUT_DIR,
  siteUrl = SITE_URL,
} = {}) {
  const docsRoot = resolve(docsDir)
  const siblingSkillsRoot = resolve(docsRoot, '..', 'skills')
  const skillsSrcRoot = skillsDir
    ? resolve(skillsDir)
    : existsSync(siblingSkillsRoot)
      ? siblingSkillsRoot
      : DEFAULT_SKILLS_DIR
  const distRoot = resolve(outDir)
  // Docs Gate 1: Verify locale symmetry between en/ and zh-CN/
  const filesByLocale = {}
  for (const locale of LOCALES) {
    const localeDir = join(docsRoot, locale)
    if (!existsSync(localeDir)) {
      throw new Error(`Docs Gate failed: missing locale directory "${locale}".`)
    }
    filesByLocale[locale] = collectMarkdownFiles(localeDir)
  }

  const baseFiles = filesByLocale[LOCALES[0]]
  for (const locale of LOCALES.slice(1)) {
    const current = filesByLocale[locale]
    const missingInCurrent = baseFiles.filter((f) => !current.includes(f))
    const extraInCurrent = current.filter((f) => !baseFiles.includes(f))
    if (missingInCurrent.length > 0 || extraInCurrent.length > 0) {
      throw new Error(
        `Docs Gate failed: locale mismatch between "${LOCALES[0]}" and "${locale}". Missing: [${missingInCurrent.join(', ')}], Extra: [${extraInCurrent.join(', ')}]`,
      )
    }
  }

  // Docs Gate 2: Verify sidebar config covers every markdown file exactly once
  for (const locale of LOCALES) {
    const diskSlugs = new Set(filesByLocale[locale].map(fileRelToSlug))
    const navSlugs = new Set()
    for (const group of SIDEBAR[locale]) {
      for (const item of group.items) {
        if (!diskSlugs.has(item.slug)) {
          throw new Error(
            `Docs Gate failed: sidebar references missing page "${locale}/${item.slug}.md".`,
          )
        }
        if (navSlugs.has(item.slug)) {
          throw new Error(`Docs Gate failed: duplicate sidebar entry "${locale}/${item.slug}".`)
        }
        navSlugs.add(item.slug)
      }
    }
    for (const slug of diskSlugs) {
      if (!navSlugs.has(slug)) {
        throw new Error(
          `Docs Gate failed: page "${locale}/${slug}.md" is not listed in apps/docs/src/nav.mjs.`,
        )
      }
    }
  }

  // Initialize Shiki dual-theme highlighter once per build
  const highlighter = await createHighlighter({
    themes: ['github-light-default', 'github-dark-default'],
    langs: ['bash', 'ts', 'tsx', 'js', 'json', 'jsonc', 'toml', 'yaml', 'html', 'css', 'markdown'],
  })

  try {
    rmSync(distRoot, { recursive: true, force: true })
    mkdirSync(join(distRoot, 'assets'), { recursive: true })

    // Copy static chrome assets & docs/assets (if non-empty)
    cpSync(join(ASSETS_SRC_DIR, 'docs.css'), join(distRoot, 'assets', 'docs.css'))
    cpSync(join(ASSETS_SRC_DIR, 'docs.js'), join(distRoot, 'assets', 'docs.js'))
    cpSync(join(ASSETS_SRC_DIR, 'favicon.svg'), join(distRoot, 'favicon.svg'))
    cpSync(join(ASSETS_SRC_DIR, '_headers'), join(distRoot, '_headers'))
    cpSync(
      join(ASSETS_SRC_DIR, 'ff3c445dfed489415f64a446ff1d7adf.txt'),
      join(distRoot, 'ff3c445dfed489415f64a446ff1d7adf.txt'),
    )

    const sharedDocsAssets = join(docsRoot, 'assets')
    if (existsSync(sharedDocsAssets)) {
      for (const entry of readdirSync(sharedDocsAssets)) {
        if (entry === '.gitkeep') continue
        cpSync(join(sharedDocsAssets, entry), join(distRoot, 'assets', entry), {
          recursive: true,
        })
      }
    }

    const searchIndex = []
    const sitemapEntries = []
    let pageCount = 0
    let markdownMirrorsCount = 0

    for (const locale of LOCALES) {
      const ui = UI_TEXT[locale]
      const flatNav = SIDEBAR[locale].flatMap((group) =>
        group.items.map((item) => ({
          ...item,
          sectionTitle: group.title,
          url: slugToUrl(locale, item.slug),
        })),
      )

      for (let i = 0; i < flatNav.length; i += 1) {
        const current = flatNav[i]
        const relFile = current.slug === 'index' ? 'index.md' : `${current.slug}.md`
        const sourceRelPath = `${locale}/${relFile}`
        const sourceFile = join(docsRoot, locale, relFile)
        const rawMarkdown = readFileSync(sourceFile, 'utf8')

        // Docs Gate 3: Validate unique H1 (ignoring fenced code blocks)
        const markdownWithoutFences = rawMarkdown.replace(/^```[\s\S]*?^```[ \t]*$/gm, '')
        const h1Matches = [...markdownWithoutFences.matchAll(/^#\s+(.+)$/gm)]
        if (h1Matches.length !== 1) {
          throw new Error(
            `Docs Gate failed: "${sourceRelPath}" must contain exactly one "# H1" heading (found ${h1Matches.length}).`,
          )
        }
        const h1Title = h1Matches[0][1].trim()

        const headings = []
        const usedIds = new Map()

        const md = new Marked({ gfm: true, breaks: false })
        md.use({
          renderer: {
            heading({ tokens, depth }) {
              const inlineHtml = this.parser.parseInline(tokens)
              const plainText = stripHtmlTags(inlineHtml)
              if (depth === 1) {
                return `<h1>${inlineHtml}</h1>\n`
              }
              const id = slugifyHeading(plainText, usedIds)
              if (depth === 2 || depth === 3) {
                headings.push({ depth, id, text: plainText })
              }
              return `<h${depth} id="${escapeHtml(id)}">${inlineHtml}<a class="heading-anchor" href="#${encodeURIComponent(id)}" aria-label="Link to ${escapeHtml(plainText)}">#</a></h${depth}>\n`
            },
            link({ href, title: linkTitle, tokens }) {
              const labelHtml = this.parser.parseInline(tokens)
              const resolved = resolveDocLink(href, sourceFile, docsRoot)
              const titleAttr = linkTitle ? ` title="${escapeHtml(linkTitle)}"` : ''
              const extAttrs = resolved.external ? ' target="_blank" rel="noopener noreferrer"' : ''
              return `<a href="${escapeHtml(resolved.href)}"${titleAttr}${extAttrs}>${labelHtml}</a>`
            },
            code({ text, lang }) {
              const rawLang = (lang || 'text').trim().toLowerCase()
              const normalizedLang = rawLang === 'yml' ? 'yaml' : rawLang
              const shikiLang = SUPPORTED_SHIKI_LANGS.has(normalizedLang) ? normalizedLang : 'text'
              const highlighted = highlighter.codeToHtml(text, {
                lang: shikiLang,
                themes: {
                  light: 'github-light-default',
                  dark: 'github-dark-default',
                },
              })
              return `<div class="code-block">
                <div class="code-block-bar">
                  <span class="code-lang">${escapeHtml(rawLang || 'text')}</span>
                  <button
                    type="button"
                    class="code-copy-btn"
                    data-copy-label="${escapeHtml(ui.copyBtn)}"
                    data-copied-label="${escapeHtml(ui.copiedBtn)}"
                  >${escapeHtml(ui.copyBtn)}</button>
                </div>
                ${highlighted}
              </div>\n`
            },
            table(token) {
              const headerCells = token.header
                .map((cell) => {
                  const align = cell.align ? ` style="text-align:${cell.align}"` : ''
                  return `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`
                })
                .join('')
              const bodyRows = token.rows
                .map(
                  (row) =>
                    `<tr>${row
                      .map((cell) => {
                        const align = cell.align ? ` style="text-align:${cell.align}"` : ''
                        return `<td${align}>${this.parser.parseInline(cell.tokens)}</td>`
                      })
                      .join('')}</tr>`,
                )
                .join('\n')
              return `<div class="table-wrap"><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`
            },
          },
        })

        const contentHtml = md.parse(rawMarkdown)
        const excerpt = extractPlainExcerpt(rawMarkdown) || ui.homeDescription
        const description = current.slug === 'index' ? ui.homeDescription : excerpt

        const pageHtml = renderDocPage({
          locale,
          slug: current.slug,
          sectionTitle: current.sectionTitle,
          title: h1Title,
          description,
          contentHtml,
          headings,
          prevPage: i > 0 ? flatNav[i - 1] : null,
          nextPage: i < flatNav.length - 1 ? flatNav[i + 1] : null,
          sourceRelPath,
          siteUrl,
        })

        const targetDir =
          current.slug === 'index' ? join(distRoot, locale) : join(distRoot, locale, current.slug)
        mkdirSync(targetDir, { recursive: true })
        writeFileSync(join(targetDir, 'index.html'), pageHtml, 'utf8')
        pageCount += 1

        // Per-page clean Markdown mirror for Accept: text/markdown negotiation
        const markdownMirrorBody = rewriteMarkdownDocLinks(
          rawMarkdown,
          sourceFile,
          docsRoot,
          siteUrl,
          {
            canonicalDocUrl: `${siteUrl}${current.url}`,
            expandRefLinks: true,
            stripHtmlComments: true,
          },
        ).trim()
        const markdownMirror = `${formatMarkdownFrontmatter({
          title: h1Title,
          description,
          canonical: `${siteUrl}${current.url}`,
          lang: ui.langAttr,
          llms: `${siteUrl}/llms.txt`,
        })}${markdownMirrorBody}\n`
        const mirrorDir =
          current.slug === 'index'
            ? join(distRoot, '__md', locale)
            : join(distRoot, '__md', locale, current.slug)
        mkdirSync(mirrorDir, { recursive: true })
        writeFileSync(join(mirrorDir, 'index.md'), markdownMirror, 'utf8')
        markdownMirrorsCount += 1

        searchIndex.push({
          locale,
          url: current.url,
          title: h1Title,
          section: current.sectionTitle,
          headings: headings.map((h) => h.text),
          excerpt,
          body: extractSearchBody(rawMarkdown),
        })

        sitemapEntries.push({
          loc: `${siteUrl}${current.url}`,
          en: `${siteUrl}${slugToUrl('en', current.slug)}`,
          zh: `${siteUrl}${slugToUrl('zh-CN', current.slug)}`,
        })
      }
    }

    // Gateway index.html, 404.html, search-index.json, sitemap.xml, robots.txt
    writeFileSync(join(distRoot, 'index.html'), renderGatewayHtml(siteUrl), 'utf8')
    writeFileSync(join(distRoot, '404.html'), renderNotFoundHtml(), 'utf8')
    writeFileSync(join(distRoot, 'search-index.json'), JSON.stringify(searchIndex), 'utf8')

    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntries
  .map(
    (entry) => `  <url>
    <loc>${escapeHtml(entry.loc)}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(entry.en)}" />
    <xhtml:link rel="alternate" hreflang="zh-CN" href="${escapeHtml(entry.zh)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(entry.en)}" />
  </url>`,
  )
  .join('\n')}
</urlset>
`
    writeFileSync(join(distRoot, 'sitemap.xml'), sitemapXml, 'utf8')
    writeFileSync(
      join(distRoot, 'robots.txt'),
      `User-agent: *\nContent-Signal: ai-train=yes, search=yes, ai-input=yes\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
      'utf8',
    )

    // Plain Markdown endpoints for direct AI agent fetching (zero HTML chrome)
    const exportPlainAgentSetup = (locale, outRelPath) => {
      const src = join(docsRoot, locale, 'tools', 'agent-setup.md')
      if (!existsSync(src)) return
      const raw = readFileSync(src, 'utf8')
      const rewritten = rewriteMarkdownDocLinks(raw, src, docsRoot, siteUrl)
      const dest = join(distRoot, outRelPath)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, rewritten, 'utf8')
    }
    exportPlainAgentSetup('en', 'agent-setup.md')
    exportPlainAgentSetup('zh-CN', join('zh-CN', 'agent-setup.md'))

    // Build llmstxt.org compliant /llms.txt plus lossless per-locale /llms-full.txt & /zh-CN/llms-full.txt
    const entryByLocaleAndSlug = new Map(
      searchIndex.map((entry) => {
        const rel = entry.url.replace(new RegExp(`^/${entry.locale}/`), '').replace(/\/$/, '')
        return [`${entry.locale}:${rel || 'index'}`, entry]
      }),
    )

    const renderLlmsSectionLinks = (locale) =>
      SIDEBAR[locale]
        .map((group) => {
          const lines = group.items.map((item) => {
            const entry = entryByLocaleAndSlug.get(`${locale}:${item.slug}`)
            const url = `${siteUrl}${slugToUrl(locale, item.slug)}`
            const summary = entry?.excerpt ? `: ${entry.excerpt}` : ''
            return `- [${item.label}](${url})${summary}`
          })
          return `### ${group.title}\n\n${lines.join('\n')}`
        })
        .join('\n\n')

    const enDocCount = SIDEBAR.en.flatMap((group) => group.items).length
    const zhDocCount = SIDEBAR['zh-CN'].flatMap((group) => group.items).length
    const llmsTxt = `# MaskRail Documentation

> Open-source local-first redaction engine and developer documentation for text, image, and PDF sanitization in browsers, Node.js, CLI, and MCP.

MaskRail runs entirely locally in the browser or on disk without uploading raw logs, configs, images, or PDFs.

## Machine-Readable Endpoints & Core Resources

- [Full English Documentation (single Markdown)](${siteUrl}/llms-full.txt): Complete concatenation of all ${enDocCount} English documentation pages with absolute links
- [Agent Auto-Setup Spec (English Markdown)](${siteUrl}/agent-setup.md): Execution protocol for AI coding agents to configure @maskrail/mcp and the maskrail-local-redaction skill
- [MaskRail Web Workbench](https://www.maskrail.com/): Browser-local text, image, and PDF redaction application
- [GitHub Repository](https://github.com/seakee/MaskRail): Open-source monorepo (AGPL-3.0-only) publishing @maskrail/core, @maskrail/rules, @maskrail/image-redactor-core, @maskrail/pdf-redactor-core, @maskrail/local-files, @maskrail/cli, and @maskrail/mcp

## English Documentation

${renderLlmsSectionLinks('en')}

## Optional

- [Full Simplified Chinese Documentation (single Markdown)](${siteUrl}/zh-CN/llms-full.txt): 完整简体中文 ${zhDocCount} 篇开源文档聚合版
- [Agent Auto-Setup Spec (Simplified Chinese Markdown)](${siteUrl}/zh-CN/agent-setup.md): 面向 AI 编程助手的简体中文自动配置规范

${renderLlmsSectionLinks('zh-CN')}
`
    writeFileSync(join(distRoot, 'llms.txt'), llmsTxt, 'utf8')

    // Root gateway Markdown mirror for Accept: text/markdown negotiation
    const rootMarkdownMirror = `${formatMarkdownFrontmatter({
      title: 'MaskRail Documentation',
      description:
        'Open-source local-first redaction engine and developer documentation for text, image, and PDF sanitization in browsers, Node.js, CLI, and MCP.',
      canonical: `${siteUrl}/`,
      lang: 'en',
      llms: `${siteUrl}/llms.txt`,
    })}${llmsTxt.trim()}\n`
    mkdirSync(join(distRoot, '__md'), { recursive: true })
    writeFileSync(join(distRoot, '__md', 'index.md'), rootMarkdownMirror, 'utf8')
    markdownMirrorsCount += 1

    const buildLocaleLlmsFull = (locale, outRelPath, headingTitle, introLine) => {
      const flatNav = SIDEBAR[locale].flatMap((group) => group.items)
      const sections = flatNav.map((item) => {
        const src = join(docsRoot, locale, `${item.slug}.md`)
        const raw = readFileSync(src, 'utf8')
        const canonicalDocUrl = `${siteUrl}${slugToUrl(locale, item.slug)}`
        const sanitized = rewriteMarkdownDocLinks(raw, src, docsRoot, siteUrl, {
          canonicalDocUrl,
          expandRefLinks: true,
          stripHtmlComments: true,
        }).trim()
        return `---\n\nCanonical URL: ${canonicalDocUrl}\n\n${sanitized}`
      })
      const fullDoc = `# ${headingTitle}\n\n> ${introLine}\n\n${sections.join('\n\n')}\n`
      const dest = join(distRoot, outRelPath)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, fullDoc, 'utf8')
    }

    buildLocaleLlmsFull(
      'en',
      'llms-full.txt',
      'MaskRail Open-Source Documentation (Full English)',
      'Complete English documentation for MaskRail local-first redaction core, rules, image/PDF engines, CLI, MCP, and Agent Skill.',
    )
    buildLocaleLlmsFull(
      'zh-CN',
      join('zh-CN', 'llms-full.txt'),
      'MaskRail 开源文档完整版（简体中文）',
      'MaskRail 本地优先脱敏核心、规则库、图片/PDF 引擎、CLI、MCP 与 Agent Skill 完整简体中文文档。',
    )

    // Agent Skills Discovery RFC v0.2.0 directory (/.well-known/agent-skills/)
    const skillsRoot = join(distRoot, '.well-known', 'agent-skills')
    const canonicalSkillSrc = join(skillsSrcRoot, 'maskrail-local-redaction', 'SKILL.md')
    if (!existsSync(canonicalSkillSrc)) {
      throw new Error(
        `Agent Skills build failed: missing canonical skill source "${canonicalSkillSrc}".`,
      )
    }
    const canonicalSkillContent = readFileSync(canonicalSkillSrc, 'utf8')
    const canonicalSkillMeta = parseSkillFrontmatter(canonicalSkillContent, canonicalSkillSrc)

    const agentSetupSrc = join(docsRoot, 'en', 'tools', 'agent-setup.md')
    if (!existsSync(agentSetupSrc)) {
      throw new Error(`Agent Skills build failed: missing source "${agentSetupSrc}".`)
    }
    const agentSetupDescription =
      'Auto-configure the local @maskrail/mcp server and install the maskrail-local-redaction Agent Skill for Claude Code, Codex, Cursor, VS Code Copilot, OpenCode, Windsurf, Cline, Roo Code, or Gemini CLI.'
    const agentSetupRewritten = rewriteMarkdownDocLinks(
      readFileSync(agentSetupSrc, 'utf8'),
      agentSetupSrc,
      docsRoot,
      siteUrl,
      {
        canonicalDocUrl: `${siteUrl}/en/tools/agent-setup/`,
        expandRefLinks: true,
        stripHtmlComments: true,
      },
    )
    const agentSetupSkillContent = `---\nname: maskrail-agent-setup\ndescription: ${JSON.stringify(agentSetupDescription)}\n---\n\n${agentSetupRewritten}`

    const skillEntries = [
      {
        name: canonicalSkillMeta.name,
        description: canonicalSkillMeta.description,
        content: canonicalSkillContent,
      },
      {
        name: 'maskrail-agent-setup',
        description: agentSetupDescription,
        content: agentSetupSkillContent,
      },
    ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

    const agentSkills = skillEntries.map((skill) => {
      const dest = join(skillsRoot, skill.name, 'SKILL.md')
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, skill.content, 'utf8')
      const digest = createHash('sha256')
        .update(Buffer.from(skill.content, 'utf8'))
        .digest('hex')
      return {
        name: skill.name,
        type: 'skill-md',
        description: skill.description,
        url: `/.well-known/agent-skills/${skill.name}/SKILL.md`,
        digest: `sha256:${digest}`,
      }
    })

    const agentSkillsIndex = {
      $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
      skills: agentSkills,
    }
    writeFileSync(
      join(skillsRoot, 'index.json'),
      `${JSON.stringify(agentSkillsIndex, null, 2)}\n`,
      'utf8',
    )

    return {
      pageCount,
      searchEntries: searchIndex.length,
      sitemapCount: sitemapEntries.length,
      markdownMirrorsCount,
      agentSkillsCount: agentSkills.length,
      outDir: distRoot,
    }
  } finally {
    highlighter.dispose()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const start = performance.now()
  const stats = await buildDocs()
  const ms = Math.round(performance.now() - start)
  console.log(
    `[maskrail-docs] Built ${stats.pageCount} pages + gateway + 404 + search index (${stats.searchEntries} entries) in ${ms}ms -> ${stats.outDir}`,
  )
}
