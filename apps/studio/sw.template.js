const CACHE_PREFIX = 'maskrail-static-'
const CACHE_NAME = `${CACHE_PREFIX}__CACHE_VERSION__`
const scopeUrl = new URL(self.registration.scope)
const PRECACHE_URLS = __PRECACHE_URLS__.map((path) => new URL(path, scopeUrl).pathname)
const INDEX_URL = new URL('index.html', scopeUrl).pathname
const CACHEABLE_DESTINATIONS = new Set(['script', 'style', 'worker', 'font', 'image', 'manifest'])

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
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
    event.respondWith(fetch(request).catch(() => caches.match(INDEX_URL, { ignoreVary: true })))
    return
  }

  const shouldCache = CACHEABLE_DESTINATIONS.has(request.destination) || PRECACHE_URLS.includes(url.pathname)
  if (!shouldCache) {
    return
  }

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached) {
        return cached
      }
      return fetch(request).then((response) => {
        if (!response.ok) {
          return response
        }
        const responseForCache = response.clone()
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, responseForCache))
        return response
      })
    }),
  )
})
