// Версия приложения на устройстве (docs/app.md, «Обновление»): единственное место с Cache API и service worker.
// Версия — файлы из version.json (путь, размер, хеш) в кэше `satzbau-<версия>`; какая стоит — `__current` в
// `satzbau-meta`. Качает только install — по кнопке или при первом открытии; public/sw.js отдаёт из кэша.
const BASE = import.meta.env.BASE_URL
const META = 'satzbau-meta'
// пакет записей слов: свой кэш вне версий — обновление приложения его не трогает и заново не качает
const MEDIA = 'satzbau-media'
const PREFIX = 'satzbau-'
// без байтов дольше — обрыв: обновление не висит вечно
const STALL = 30_000
const on = () => !import.meta.env.DEV && typeof caches !== 'undefined'

export type File = { path: string; size: number; hash: string }
export type Remote = { version: string; files: File[] }
export type Progress = (got: number, total: number) => void

const url = (path: string) => new URL(BASE + path, location.origin).href
const box = (v: string) => `${PREFIX}${v}`
// свои кэши: версии satzbau и прошлый workbox этого же адреса; кэши других приложений домена не трогаем
const mine = (k: string) => k.startsWith(PREFIX) || (k.startsWith('workbox-') && k.endsWith(new URL(BASE, location.origin).href))

// SHA-256, первые 16 знаков — как в version.json (vite.config.ts)
export async function hash(b: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', b))
  return [...d].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

export function register() {
  if (on() && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => {})
}

// хранилище может отказать (данные сайта запрещены, приватный режим) — тогда версии нет, приложение работает из сети
export async function installed(): Promise<Remote | null> {
  if (!on()) return null
  try {
    const r = await (await caches.open(META)).match(url('__current'))
    return r ? ((await r.json()) as Remote) : null
  } catch {
    return null
  }
}

// версия на сервере: один маленький файл мимо всех кэшей
export async function check(): Promise<Remote> {
  const r = await fetch(url('version.json'), { cache: 'no-store' })
  if (!r.ok) throw new Error(`version.json: ${r.status}`)
  return (await r.json()) as Remote
}

// что придётся качать: файлы, которых с тем же хешем нет в поставленной версии
async function plan(remote: Remote): Promise<{ old: Remote | null; todo: Set<string>; total: number }> {
  const old = await installed()
  const same = new Map(old?.files.map((f) => [f.path, f.hash]))
  const todo = new Set(remote.files.filter((f) => same.get(f.path) !== f.hash).map((f) => f.path))
  return { old, todo, total: remote.files.filter((f) => todo.has(f.path)).reduce((n, f) => n + f.size, 0) }
}

export const size = async (remote: Remote): Promise<number> => (await plan(remote)).total

// файл целиком; нет байтов STALL мс или отмена — обрыв. ?v=хеш — мимо кэша CDN: иначе он мог бы отдать прошлый файл
async function load(f: File, stop: AbortSignal, more: (n: number) => void): Promise<ArrayBuffer> {
  const ctl = new AbortController()
  const abort = () => ctl.abort()
  if (stop.aborted) abort()
  stop.addEventListener('abort', abort)
  let timer = setTimeout(abort, STALL)
  try {
    const res = await fetch(`${url(f.path)}?v=${f.hash}`, { cache: 'no-store', signal: ctl.signal })
    if (!res.ok) throw new Error(`${f.path}: ${res.status}`)
    const parts: Uint8Array<ArrayBuffer>[] = []
    const reader = res.body!.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      clearTimeout(timer)
      timer = setTimeout(abort, STALL)
      parts.push(value)
      more(value.length)
    }
    return await new Blob(parts).arrayBuffer()
  } finally {
    clearTimeout(timer)
    stop.removeEventListener('abort', abort)
  }
}

// Ставит версию: качает изменённые файлы и сверяет каждый с version.json (размер и хеш), прочие берёт из старой; потом
// делает её текущей и удаляет свои старые кэши. Сбой или отмена — недокачанная версия удаляется, текущая остаётся.
// Журнал (IndexedDB) — другое хранилище: его это не трогает.
export async function install(remote: Remote, progress: Progress, stop: AbortSignal = new AbortController().signal): Promise<void> {
  const { old, todo, total } = await plan(remote)
  if (old?.version === remote.version) return
  const name = box(remote.version)
  try {
    const from = old ? await caches.open(box(old.version)) : null
    const c = await caches.open(name)
    let got = 0
    progress(0, total)
    for (const f of remote.files) {
      const u = url(f.path)
      const kept = !todo.has(f.path) && from ? await from.match(u) : undefined
      if (kept) {
        await c.put(u, kept)
        continue
      }
      const body = await load(f, stop, (n) => progress((got = Math.min(got + n, total)), total))
      if (body.byteLength !== f.size || (await hash(body)) !== f.hash) throw new Error(`${f.path} не совпал с version.json`)
      await c.put(u, new Response(body, { headers: { 'Content-Type': type(f.path) } }))
    }
    await (await caches.open(META)).put(url('__current'), new Response(JSON.stringify(remote)))
  } catch (e) {
    await caches.delete(name).catch(() => {})
    throw e
  }
  for (const k of await caches.keys()) if (mine(k) && k !== META && k !== MEDIA && k !== name) await caches.delete(k)
}

const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', gz: 'application/gzip' }
const type = (path: string) => TYPES[path.split('.').pop()!] ?? 'application/octet-stream'

// Первое открытие: своей версии на устройстве нет — ставим ту, что на сервере (с прогрессом на экране загрузки).
// may — можно ли пробовать: после неудачной установки — не чаще раза в сутки (решает ui по настройке failed).
// 'failed' — установка началась и сорвалась (трафик уже потрачен); нет сети — 'skip', попробуем при следующем открытии.
export async function first(progress: Progress, may: boolean): Promise<'ok' | 'skip' | 'failed'> {
  register()
  if (!on() || !may || (await installed())) return 'skip'
  let remote: Remote
  try {
    remote = await check()
  } catch {
    return 'skip'
  }
  try {
    await install(remote, progress)
    return 'ok'
  } catch {
    return 'failed'
  }
}

// файл поставленной версии, если он есть: база читается отсюда, а не второй раз из сети
export async function cached(path: string): Promise<Response | undefined> {
  const v = await installed()
  if (!v) return undefined
  try {
    return await (await caches.open(box(v.version))).match(url(path))
  } catch {
    return undefined
  }
}

// Пакет записей слов (docs/app.md, «Озвучка»): лежит один, последний скачанный — и после обновления, где пакет новее
// (path — другое имя): тогда звучит прошлый, а в настройках — «обновить записи».
export async function saved(): Promise<{ path: string; body: ArrayBuffer } | null> {
  if (typeof caches === 'undefined') return null
  try {
    const c = await caches.open(MEDIA)
    const [k] = await c.keys()
    const r = k && (await c.match(k.url))
    return r ? { path: new URL(k.url).pathname.slice(new URL(BASE, location.origin).pathname.length), body: await r.arrayBuffer() } : null
  } catch {
    return null
  }
}

export async function save(path: string, size: number, progress: Progress, stop: AbortSignal): Promise<ArrayBuffer> {
  let got = 0
  progress(0, size)
  const body = await load({ path, size, hash: String(size) }, stop, (n) => progress((got = Math.min(got + n, size)), size))
  if (body.byteLength !== size) throw new Error(`${path}: ${body.byteLength} байт вместо ${size}`)
  await caches.delete(MEDIA)
  await (await caches.open(MEDIA)).put(url(path), new Response(body, { headers: { 'Content-Type': type(path) } }))
  return body
}

export async function drop(): Promise<void> {
  if (typeof caches !== 'undefined') await caches.delete(MEDIA)
}
