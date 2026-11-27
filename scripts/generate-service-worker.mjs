import { createHash } from 'node:crypto'
import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const workspaceDir = path.resolve(scriptDir, '..')
const distDir = path.join(workspaceDir, 'apps/studio/dist')
const templatePath = path.join(workspaceDir, 'apps/studio/sw.template.js')
const outputPath = path.join(distDir, 'sw.js')

async function listFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const relativePath = path.posix.join(prefix, entry.name)
    if (relativePath === 'sw.js' || relativePath === '404.html') {
      continue
    }
    if (entry.isDirectory()) {
      files.push(...(await listFiles(path.join(directory, entry.name), relativePath)))
    } else if (entry.isFile()) {
      files.push(relativePath)
    }
  }

  return files.sort()
}

const files = await listFiles(distDir)
const hash = createHash('sha256')
const template = await readFile(templatePath, 'utf8')
hash.update(template)

for (const file of files) {
  const filePath = path.join(distDir, file)
  const metadata = await stat(filePath)
  hash.update(file)
  hash.update(String(metadata.size))
  hash.update(await readFile(filePath))
}

const cacheVersion = hash.digest('hex').slice(0, 12)
const source = template
  .replace('__CACHE_VERSION__', cacheVersion)
  .replace('__PRECACHE_URLS__', JSON.stringify(files))

await writeFile(outputPath, source)
process.stdout.write(`Generated apps/studio/dist/sw.js with ${files.length} precached files (${cacheVersion}).\n`)
