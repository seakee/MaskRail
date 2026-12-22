/**
 * Cloudflare Workers Static Assets entrypoint for doc.maskrail.com.
 *
 * Negotiates `Accept: text/markdown` against the clean per-page Markdown
 * mirrors built into `dist/__md/<locale>/.../index.md`, enforces the shared
 * security headers plus `Vary: Accept` on every Worker-produced response
 * (Cloudflare Static Assets does not apply `_headers` to `run_worker_first`
 * responses), and blocks direct external access to the internal `/__md/**`
 * mirror tree.
 *
 * Pure standard ESM: zero npm dependencies, zero Node.js built-ins.
 */

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
}

const ASSET_CONTENT_TYPE = 'text/markdown; charset=utf-8'
const CONTENT_SIGNAL = 'ai-train=yes, search=yes, ai-input=yes'
const MIRROR_CACHE_CONTROL = 'public, max-age=300'
const MIRROR_ROOT = '/__md'
const NOT_FOUND_ASSET = '/404.html'

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/
const MAX_ACCEPT_LENGTH = 4096
const MAX_PATHNAME_LENGTH = 1024
const RFC_QVALUE_RE = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/

function hasForbiddenPathChars(value) {
  return CONTROL_CHARS_RE.test(value) || value.includes('\\') || value.includes('..')
}

function resolveDotSegments(rawPath) {
  const stack = []
  for (const rawSeg of String(rawPath ?? '').replace(/\\/g, '/').split('/')) {
    if (rawSeg === '' || rawSeg === '.') continue
    if (rawSeg === '..') {
      stack.pop()
      continue
    }
    stack.push(rawSeg)
  }
  return stack
}

function targetsMirrorNamespace(candidate) {
  const segments = resolveDotSegments(candidate)
  if (segments.length === 0) return false
  return segments[0].split(';')[0].toLowerCase() === MIRROR_ROOT.slice(1)
}

function isInternalMirrorPath(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return false
  let current = pathname
  for (let depth = 0; depth < 3; depth += 1) {
    if (hasForbiddenPathChars(current) || targetsMirrorNamespace(current)) {
      return true
    }
    const next = decodePathnameSafely(current)
    if (next === null) return true
    if (next === current) break
    current = next
  }
  return hasForbiddenPathChars(current) || targetsMirrorNamespace(current)
}

function parseQualityFactor(rawValue) {
  const value = rawValue.trim()
  if (!RFC_QVALUE_RE.test(value)) return null
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return null
  return parsed
}

function mediaRangeQuality(mediaRange) {
  const parts = mediaRange.split(';')
  const type = parts[0].trim().toLowerCase()
  if (type === '') return null

  let quality = 1
  let seenQ = false
  for (const rawParam of parts.slice(1)) {
    const eqIdx = rawParam.indexOf('=')
    if (eqIdx === -1) continue
    const name = rawParam.slice(0, eqIdx).trim().toLowerCase()
    if (name !== 'q') continue
    if (seenQ) return null
    const parsed = parseQualityFactor(rawParam.slice(eqIdx + 1))
    if (parsed === null) return null
    quality = parsed
    seenQ = true
  }

  return { type, quality }
}

/**
 * RFC 9110 content negotiation for Markdown twins.
 *
 * Explicit `text/markdown` wins only when it is acceptable and not strictly
 * less preferred than an explicit `text/html` range. Wildcards, malformed `q`
 * values, duplicate `q` params, and unknown media types are ignored, so ordinary
 * browser requests keep receiving HTML.
 */
export function prefersMarkdown(acceptHeader) {
  if (acceptHeader === null || acceptHeader === undefined) return false
  const header = String(acceptHeader)
  if (header.trim() === '' || header.length > MAX_ACCEPT_LENGTH) return false

  let markdownQuality = -1
  let htmlQuality = 0

  for (const rawRange of header.split(',')) {
    const parsed = mediaRangeQuality(rawRange)
    if (parsed === null) continue
    if (parsed.type === 'text/markdown') {
      markdownQuality = Math.max(markdownQuality, parsed.quality)
    } else if (parsed.type === 'text/html') {
      htmlQuality = Math.max(htmlQuality, parsed.quality)
    }
  }

  return markdownQuality > 0 && markdownQuality >= htmlQuality
}

function decodePathnameSafely(pathname) {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return null
  }
}

/**
 * Map a request pathname to its clean Markdown mirror path, or `null` when the
 * path must not be negotiated (assets, existing `.md`/`.html` files, traversal
 * attempts, control characters, or the internal `/__md/**` tree itself).
 */
export function resolveMarkdownAssetPath(pathname) {
  if (
    typeof pathname !== 'string' ||
    pathname.length === 0 ||
    pathname.length > MAX_PATHNAME_LENGTH
  ) {
    return null
  }

  const decoded = decodePathnameSafely(pathname)
  if (decoded === null) return null

  if (hasForbiddenPathChars(pathname) || hasForbiddenPathChars(decoded)) return null
  if (decoded.split('/').length !== pathname.split('/').length) return null
  if (isInternalMirrorPath(pathname)) return null

  let normalized = `/${pathname}`.replace(/\/{2,}/g, '/')
  if (targetsMirrorNamespace(normalized)) return null

  if (normalized.toLowerCase().endsWith('/index.html')) {
    normalized = normalized.slice(0, -'/index.html'.length) || '/'
  }

  const segments = normalized.split('/').filter((segment) => segment.length > 0)
  const lastSegment = segments.length > 0 ? segments[segments.length - 1] : ''
  if (lastSegment.includes('.')) return null

  const suffix = segments.length > 0 ? `${segments.join('/')}/` : ''
  return `${MIRROR_ROOT}/${suffix}index.md`
}

/**
 * Merge `Vary: Accept` into an existing `Vary` header value, de-duplicating
 * tokens case-insensitively and preserving their original order.
 */
export function appendVaryAccept(existing) {
  const tokens = []
  const seen = new Set()
  for (const rawToken of String(existing ?? '').split(',')) {
    const token = rawToken.trim()
    if (token === '') continue
    const key = token.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tokens.push(token)
  }
  if (!seen.has('accept')) tokens.push('Accept')
  return tokens.join(', ')
}

/**
 * Build RFC 8288 / RFC 9727 Link header values pointing agents to /llms.txt
 * (`describedby`) and the matching documentation landing page (`service-doc`).
 */
export function buildDiscoveryLinkHeader(pathname) {
  const collapsed = `/${String(pathname ?? '/')}`.replace(/\/{2,}/g, '/')
  const firstSegment = collapsed.split('/').filter(Boolean)[0] ?? ''
  const docsEntry = firstSegment.toLowerCase() === 'zh-cn' ? '/zh-CN/' : '/en/'
  return `</llms.txt>; rel="describedby"; type="text/plain", <${docsEntry}>; rel="service-doc"; type="text/html"`
}

/**
 * Clone an asset response's headers and attach `SECURITY_HEADERS`, `Vary: Accept`
 * (merged with any existing tokens), and optional per-route overrides.
 */
function applyResponseHeaders(assetResponse, overrides = {}) {
  const headers = new Headers(assetResponse.headers)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value)
  }
  headers.set('Vary', appendVaryAccept(headers.get('Vary')))
  for (const [name, value] of Object.entries(overrides)) {
    headers.set(name, value)
  }
  return headers
}

async function fetchMirror(env, url, mdPath) {
  const mirrorUrl = new URL(mdPath, url.origin)
  return env.ASSETS.fetch(new Request(mirrorUrl.toString(), { method: 'GET' }))
}

async function buildMirrorResponse(request, mirrorResponse, pathname) {
  const buffer = await mirrorResponse.arrayBuffer()
  const tokens = Math.floor(buffer.byteLength / 4)
  const headers = applyResponseHeaders(mirrorResponse, {
    'Content-Type': ASSET_CONTENT_TYPE,
    'Content-Signal': CONTENT_SIGNAL,
    'x-markdown-tokens': String(tokens),
    'Cache-Control': MIRROR_CACHE_CONTROL,
  })
  headers.delete('content-encoding')
  headers.delete('content-length')
  headers.delete('etag')
  headers.delete('x-robots-tag')
  headers.append('Link', buildDiscoveryLinkHeader(pathname))

  return new Response(request.method === 'HEAD' ? null : buffer, {
    status: 200,
    headers,
  })
}

async function buildNotFoundResponse(request, env, url) {
  const notFoundUrl = new URL(NOT_FOUND_ASSET, url.origin)
  const assetResponse = await env.ASSETS.fetch(
    new Request(notFoundUrl.toString(), { method: 'GET' }),
  )
  const body = await assetResponse.arrayBuffer()
  const headers = applyResponseHeaders(assetResponse)
  headers.delete('content-encoding')
  headers.delete('content-length')
  headers.delete('etag')
  return new Response(request.method === 'HEAD' ? null : body, {
    status: 404,
    headers,
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (isInternalMirrorPath(url.pathname)) {
      return buildNotFoundResponse(request, env, url)
    }

    const negotiable = request.method === 'GET' || request.method === 'HEAD'
    const mdPath = negotiable
      ? resolveMarkdownAssetPath(url.pathname)
      : null

    if (mdPath && prefersMarkdown(request.headers.get('accept'))) {
      const mirrorResponse = await fetchMirror(env, url, mdPath)
      if (mirrorResponse.status === 200) {
        return buildMirrorResponse(request, mirrorResponse, url.pathname)
      }
      if (typeof mirrorResponse.body?.cancel === 'function') {
        await mirrorResponse.body.cancel().catch(() => {})
      }
      // No mirror for this route: fall through to the HTML asset so the
      // original status (for example 404 for an unknown path) is preserved.
    }

    const assetResponse = await env.ASSETS.fetch(request)
    const headers = applyResponseHeaders(assetResponse)
    if (assetResponse.status === 200) {
      headers.append('Link', buildDiscoveryLinkHeader(url.pathname))
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    })
  },
}
