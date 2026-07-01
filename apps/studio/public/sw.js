const CACHE_NAME = 'maskrail-static-v3'
const scopeUrl = new URL(self.registration.scope)
const APP_SHELL = ['.', 'index.html', 'favicon.ico', 'favicon.svg', 'manifest.webmanifest'].map(
  (path) => new URL(path, scopeUrl).pathname,
)
const CACHEABLE_DESTINATIONS = new Set(['script', 'style', 'worker', 'font', 'image', 'manifest'])

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') {
    return
  }

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(new URL('index.html', scopeUrl).pathname)))
    return
  }

  const assetsPath = new URL('assets/', scopeUrl).pathname
  const shouldCache =
    CACHEABLE_DESTINATIONS.has(request.destination) ||
    url.pathname.startsWith(assetsPath) ||
    APP_SHELL.includes(url.pathname)

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (!shouldCache || !response.ok) {
          return response
        }
        const responseForCache = response.clone()
        return caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(request, responseForCache))
          .then(() => response)
          .catch(() => response)
      })
      .catch(() => caches.match(request)),
  )
})
