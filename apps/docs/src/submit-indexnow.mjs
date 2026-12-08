import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const HOST = 'doc.maskrail.com'
const INDEXNOW_KEY = 'ff3c445dfed489415f64a446ff1d7adf'
const KEY_LOCATION = `https://${HOST}/${INDEXNOW_KEY}.txt`
const SITEMAP_URL = `https://${HOST}/sitemap.xml`
const ENDPOINT = 'https://api.indexnow.org/IndexNow'

const dryRun = process.argv.includes('--dry-run')

function parseLocUrls(xml) {
  const urls = []
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const url = match[1].trim()
    if (url.startsWith(`https://${HOST}/`)) {
      urls.push(url)
    }
  }
  return [...new Set(urls)]
}

async function main() {
  const localKeyPath = resolve(import.meta.dirname, `./assets/${INDEXNOW_KEY}.txt`)
  const localKey = readFileSync(localKeyPath, 'utf8').trim()
  if (localKey !== INDEXNOW_KEY) {
    throw new Error(`Local IndexNow key file mismatch at ${localKeyPath}`)
  }

  let sitemapXml
  if (dryRun) {
    const localSitemapPath = resolve(import.meta.dirname, '../dist/sitemap.xml')
    sitemapXml = readFileSync(localSitemapPath, 'utf8')
  } else {
    const keyRes = await fetch(KEY_LOCATION)
    const remoteKey = (await keyRes.text()).trim()
    if (!keyRes.ok || remoteKey !== INDEXNOW_KEY) {
      throw new Error(
        `Remote key verification failed at ${KEY_LOCATION}: HTTP ${keyRes.status}`,
      )
    }
    const smRes = await fetch(SITEMAP_URL)
    if (!smRes.ok) {
      throw new Error(`Failed to fetch ${SITEMAP_URL}: HTTP ${smRes.status}`)
    }
    sitemapXml = await smRes.text()
  }

  const urlList = parseLocUrls(sitemapXml)
  if (urlList.length === 0) {
    throw new Error('No URLs discovered in sitemap.xml')
  }

  const payload = {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  }

  if (dryRun) {
    console.log(
      `[dry-run] IndexNow payload ready for ${HOST}: ${urlList.length} URLs (keyLocation=${KEY_LOCATION})`,
    )
    return
  }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  })
  const body = await res.text()
  if (res.status !== 200 && res.status !== 202) {
    throw new Error(`IndexNow submission failed: HTTP ${res.status} ${body}`)
  }
  console.log(
    `IndexNow submitted ${urlList.length} URLs for ${HOST} -> HTTP ${res.status}${body ? ` (${body.trim()})` : ''}`,
  )
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
