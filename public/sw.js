// Service worker der Satzbau (docs/app.md, «Обновление»). Этот файл не меняется от версии к версии: браузер сам
// перепроверяет его при открытии, и изменённый ставил бы сразу. Поэтому сам он ничего не качает — отдаёт файлы из кэша
// версии, которую поставила страница по кнопке (src/store/offline.ts), а чего там нет — из сети.
const META = 'satzbau-meta'
const scope = self.registration.scope

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

async function version() {
  const r = await (await caches.open(META)).match(scope + '__current')
  return r ? `satzbau-${(await r.json()).version}` : null
}

async function answer(req, page) {
  const key = page ? scope + 'index.html' : req
  const v = await version()
  if (v) return (await (await caches.open(v)).match(key, { ignoreSearch: true })) ?? fetch(req)
  // своей версии ещё нет (первое открытие, кэш прошлого service worker) — сеть, без сети — любой кэш
  try {
    return await fetch(req)
  } catch (e) {
    const hit = await caches.match(key, { ignoreSearch: true })
    if (hit) return hit
    throw e
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  // no-store — страница качает новую версию или спрашивает version.json: мимо кэша
  if (req.method !== 'GET' || req.cache === 'no-store' || !req.url.startsWith(scope)) return
  // переход по адресу приложения — его страница; по ссылке на файл (база) — сам файл
  const page = req.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(new URL(req.url).pathname)
  e.respondWith(answer(req, page))
})
