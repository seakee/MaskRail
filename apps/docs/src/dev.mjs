import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync, watch } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDocs } from './build.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DOCS_DIR = resolve(__dirname, '../../../docs')
const SRC_DIR = __dirname
const DIST_DIR = resolve(__dirname, '../dist')
const PORT = Number(process.env.PORT || 4322)
const HOST = process.env.HOST || '127.0.0.1'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
}

await buildDocs()

let rebuildTimer = null
function scheduleRebuild(source) {
  clearTimeout(rebuildTimer)
  rebuildTimer = setTimeout(async () => {
    try {
      const start = performance.now()
      const stats = await buildDocs()
      console.log(`[maskrail-docs] Rebuilt ${stats.pageCount} pages (${Math.round(performance.now() - start)}ms) on change: ${source}`)
    } catch (err) {
      console.error(`[maskrail-docs] Build error:`, err.message)
    }
  }, 120)
}

watch(DOCS_DIR, { recursive: true }, (_event, filename) => scheduleRebuild(`docs/${filename ?? ''}`))
watch(SRC_DIR, { recursive: true }, (_event, filename) => scheduleRebuild(`src/${filename ?? ''}`))

const server = createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  const safePath = urlPath.replace(/^\/+/, '')
  let filePath = resolve(DIST_DIR, safePath)

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, 'index.html')
  } else if (!existsSync(filePath) && existsSync(join(filePath, 'index.html'))) {
    filePath = join(filePath, 'index.html')
  }

  if (existsSync(filePath) && statSync(filePath).isFile()) {
    const mime = MIME[extname(filePath)] || 'application/octet-stream'
    res.writeHead(200, { 'Content-Type': mime })
    res.end(readFileSync(filePath))
    return
  }

  const notFound = join(DIST_DIR, '404.html')
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(existsSync(notFound) ? readFileSync(notFound) : '404 Not Found')
})

server.listen(PORT, HOST, () => {
  console.log(`[maskrail-docs] Preview listening on http://${HOST}:${PORT}/`)
})
