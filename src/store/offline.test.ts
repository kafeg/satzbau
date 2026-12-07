// Установка версии (store/offline.ts) на заглушках CacheStorage и сервера: качаются только изменённые файлы, каждый
// сверяется с version.json, сбой не трогает текущую версию, удаляются только свои кэши.
import { createHash } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'

vi.stubEnv('DEV', false)
vi.stubGlobal('location', { origin: 'http://x' })
const BASE = import.meta.env.BASE_URL
const href = (p: string) => new URL(BASE + p, 'http://x').href

class Box {
  m = new Map<string, Response>()
  async match(u: string) {
    return this.m.get(String(u))?.clone()
  }
  async put(u: string, r: Response) {
    this.m.set(String(u), r)
  }
  async keys() {
    return [...this.m.keys()].map((url) => ({ url }))
  }
}
let boxes = new Map<string, Box>()
let refuse = false
vi.stubGlobal('caches', {
  open: async (n: string) => {
    if (refuse) throw new Error('SecurityError')
    if (!boxes.has(n)) boxes.set(n, new Box())
    return boxes.get(n)!
  },
  keys: async () => [...boxes.keys()],
  delete: async (n: string) => boxes.delete(n),
})

// сервер: путь → содержимое; served — что у него просили
let site: Record<string, string> = {}
let served: string[] = []
let broken: string | null = null
vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
  const path = new URL(u).pathname.slice(BASE.length)
  if (init?.signal?.aborted) throw new DOMException('отменено', 'AbortError')
  served.push(path)
  if (path === broken) throw new TypeError('Failed to fetch')
  if (!(path in site)) return new Response('', { status: 404 })
  return new Response(site[path])
})

const remote = (version: string, files: Record<string, string>) => ({
  version,
  files: Object.entries(files).map(([path, s]) => ({ path, size: Buffer.byteLength(s), hash: createHash('sha256').update(s).digest('hex').slice(0, 16) })),
})
const V1 = { 'index.html': '<v1>', 'assets/a-1.js': 'a1', 'build/satzbau.d1.sqlite.gz': 'база' }
const V2 = { 'index.html': '<v2>', 'assets/a-2.js': 'a2', 'build/satzbau.d1.sqlite.gz': 'база' }
const body = async (v: string, p: string) => (await (await boxes.get(`satzbau-${v}`)?.match(href(p)))?.text()) ?? null

beforeEach(() => {
  boxes = new Map()
  refuse = false
  broken = null
  served = []
})

const load = () => import('./offline.ts')

async function v1() {
  const o = await load()
  site = { ...V1, 'version.json': JSON.stringify(remote('0.2.1', V1)) }
  expect(await o.first(() => {}, true)).toBe('ok')
  served = []
  return o
}

test('первое открытие ставит всю версию; база читается из неё', async () => {
  const o = await v1()
  expect((await o.installed())?.version).toBe('0.2.1')
  expect(await (await o.cached('build/satzbau.d1.sqlite.gz'))?.text()).toBe('база')
})

test('обновление качает только изменённые файлы, неизменная база — из старой версии; свои старые кэши удаляются, чужие — нет', async () => {
  const o = await v1()
  boxes.set('workbox-precache-v2-http://x/pawpad/', new Box())
  boxes.set(`workbox-precache-v2-http://x${BASE}`, new Box())
  boxes.set('pawpad-v3', new Box())
  site = { ...V2 }
  const r = remote('0.2.2', V2)
  expect(await o.size(r)).toBe(4 + 2)
  await o.install(r, () => {})
  expect(served.sort()).toEqual(['assets/a-2.js', 'index.html'])
  expect(await body('0.2.2', 'build/satzbau.d1.sqlite.gz')).toBe('база')
  expect((await o.installed())?.version).toBe('0.2.2')
  expect([...boxes.keys()].sort()).toEqual(['pawpad-v3', 'satzbau-0.2.2', 'satzbau-meta', 'workbox-precache-v2-http://x/pawpad/'])
})

test('файл не совпал с version.json (CDN отдал прошлый) — ошибка, текущая версия и её кэш целы, недокачанное удалено', async () => {
  const o = await v1()
  site = { ...V2, 'index.html': '<v1>' }
  await expect(o.install(remote('0.2.2', V2), () => {})).rejects.toThrow(/не совпал/)
  expect((await o.installed())?.version).toBe('0.2.1')
  expect(await body('0.2.1', 'index.html')).toBe('<v1>')
  expect(boxes.has('satzbau-0.2.2')).toBe(false)
})

test('обрыв посреди обновления или отмена — то же: текущая версия цела', async () => {
  const o = await v1()
  site = { ...V2 }
  broken = 'index.html'
  await expect(o.install(remote('0.2.2', V2), () => {})).rejects.toThrow()
  broken = null
  const stop = new AbortController()
  stop.abort()
  await expect(o.install(remote('0.2.2', V2), () => {}, stop.signal)).rejects.toThrow()
  expect((await o.installed())?.version).toBe('0.2.1')
  expect([...boxes.keys()].sort()).toEqual(['satzbau-0.2.1', 'satzbau-meta'])
})

test('хранилище отказывает — версии нет, база из сети, первое открытие не ломается', async () => {
  const o = await load()
  refuse = true
  site = { ...V1, 'version.json': JSON.stringify(remote('0.2.1', V1)) }
  expect(await o.installed()).toBeNull()
  expect(await o.cached('index.html')).toBeUndefined()
  expect(await o.first(() => {}, true)).toBe('failed')
})

test('нет сети при первом открытии — пропуск; после неудачной установки не пробуем (may = false)', async () => {
  const o = await load()
  site = {}
  expect(await o.first(() => {}, true)).toBe('skip')
  site = { ...V1, 'version.json': JSON.stringify(remote('0.2.1', V1)) }
  served = []
  expect(await o.first(() => {}, false)).toBe('skip')
  expect(served).toEqual([])
})

test('пакет записей слов: свой кэш, один — последний скачанный; обновление версии его не трогает; удаляется кнопкой', async () => {
  const o = await v1()
  site = { ...V2, 'media/words.w1.bin': 'слова1', 'media/words.w2.bin': 'слова2' }
  expect(await o.saved()).toBeNull()
  await o.save('media/words.w1.bin', Buffer.byteLength('слова1'), () => {}, new AbortController().signal)
  await o.install(remote('0.2.2', V2), () => {})
  const s = await o.saved()
  expect([s?.path, new TextDecoder().decode(s?.body)]).toEqual(['media/words.w1.bin', 'слова1'])
  await o.save('media/words.w2.bin', Buffer.byteLength('слова2'), () => {}, new AbortController().signal)
  expect((await o.saved())?.path).toBe('media/words.w2.bin')
  await expect(o.save('media/words.w1.bin', 99, () => {}, new AbortController().signal)).rejects.toThrow(/байт/)
  expect((await o.saved())?.path).toBe('media/words.w2.bin')
  await o.drop()
  expect(await o.saved()).toBeNull()
})
