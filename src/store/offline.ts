// Версия приложения на устройстве (docs/app.md, «Обновление»): единственное место с Cache API и service worker.
// Версия — набор файлов из version.json (путь, размер, хеш) в кэше `satzbau-<версия>`; какая стоит — `__current`
// в `satzbau-meta`. Качает только install — по кнопке или при первом открытии; public/sw.js отдаёт из кэша.
const BASE = import.meta.env.BASE_URL
const META = 'satzbau-meta'
const on = !import.meta.env.DEV && typeof caches !== 'undefined'

export type File = { path: string; size: number; hash: string }
export type Remote = { version: string; files: File[] }
export type Progress = (got: number, total: number) => void

const url = (path: string) => new URL(BASE + path, location.origin).href
const box = (v: string) => `satzbau-${v}`

export function register() {
  if (on && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => {})
}

async function installed(): Promise<Remote | null> {
  if (!on) return null
  const r = await (await caches.open(META)).match(url('__current'))
  return r ? r.json() : null
}

// версия на сервере: один маленький файл мимо всех кэшей
export async function check(): Promise<Remote> {
  const r = await fetch(`${BASE}version.json`, { cache: 'no-store' })
  if (!r.ok) throw new Error(`version.json: ${r.status}`)
  return r.json()
}

// что придётся качать: файлы, которых с тем же хешем нет в поставленной версии
async function plan(remote: Remote): Promise<{ from: Cache | null; todo: Set<string>; total: number }> {
  const old = await installed()
  const same = new Map(old?.files.map((f) => [f.path, f.hash]))
  const from = old ? await caches.open(box(old.version)) : null
  const todo = new Set(remote.files.filter((f) => same.get(f.path) !== f.hash).map((f) => f.path))
  return { from, todo, total: remote.files.filter((f) => todo.has(f.path)).reduce((n, f) => n + f.size, 0) }
}

export const size = async (remote: Remote): Promise<number> => (await plan(remote)).total

// ставит версию: качает изменённые файлы (no-store — мимо service worker и HTTP-кэша), прочие берёт из старой; потом
// делает её текущей и удаляет старые кэши. Журнал (IndexedDB) — другое хранилище: его это не трогает.
export async function install(remote: Remote, progress: Progress): Promise<void> {
  const { from, todo, total } = await plan(remote)
  const c = await caches.open(box(remote.version))
  let got = 0
  progress(0, total)
  for (const f of remote.files) {
    const u = url(f.path)
    const old = !todo.has(f.path) && from ? await from.match(u) : undefined
    if (old) {
      await c.put(u, old)
      continue
    }
    const res = await fetch(u, { cache: 'no-store' })
    if (!res.ok) throw new Error(`${f.path}: ${res.status}`)
    const parts: Uint8Array<ArrayBuffer>[] = []
    const reader = res.body!.getReader() as ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>>
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      got += value.length
      progress(Math.min(got, total), total)
    }
    await c.put(u, new Response(new Blob(parts), { headers: { 'Content-Type': res.headers.get('Content-Type') ?? '' } }))
  }
  await (await caches.open(META)).put(url('__current'), new Response(JSON.stringify(remote)))
  for (const k of await caches.keys()) if (k !== META && k !== box(remote.version)) await caches.delete(k)
}

// первое открытие: своей версии на устройстве нет — ставим ту, что сейчас открыта (с прогрессом на экране загрузки)
export async function first(progress: Progress): Promise<void> {
  register()
  if (!on || (await installed())) return
  try {
    const remote = await check()
    if (remote.version === __VERSION__) await install(remote, progress)
  } catch {
    // без сети или сервер отдал другое — работает из сети, поставится при следующем открытии
  }
}

// файл поставленной версии, если он есть: база читается отсюда, а не второй раз из сети
export async function cached(path: string): Promise<Response | undefined> {
  if (!on) return undefined
  const v = await installed()
  return v ? (await caches.open(box(v.version))).match(url(path)) : undefined
}
