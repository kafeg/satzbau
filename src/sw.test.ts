// public/sw.js в заглушке self: отдаёт файлы поставленной версии, страницу приложения — index.html, ссылку на файл —
// сам файл; no-store — мимо; своей версии нет — сеть, без сети — любой кэш.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const SCOPE = 'http://x/satzbau/'
type Req = { url: string; method: string; cache: string; mode: string }

function worker(boxes: Record<string, Record<string, string>>, net: (u: string) => string | null) {
  const strip = (u: string) => u.split('?')[0]!
  const box = (m: Record<string, string>) => ({
    match: async (k: Req | string, o?: { ignoreSearch?: boolean }) => {
      const u = typeof k === 'string' ? k : k.url
      const v = m[o?.ignoreSearch ? strip(u) : u]
      return v === undefined ? undefined : new Response(v)
    },
  })
  const caches = {
    open: async (n: string) => box((boxes[n] ??= {})),
    match: async (k: Req | string, o?: { ignoreSearch?: boolean }) => {
      for (const m of Object.values(boxes)) {
        const r = await box(m).match(k, o)
        if (r) return r
      }
      return undefined
    },
  }
  const fetch = async (r: Req) => {
    const v = net(r.url)
    if (v === null) throw new TypeError('Failed to fetch')
    return new Response(v)
  }
  const on: Record<string, (e: unknown) => void> = {}
  const self = { registration: { scope: SCOPE }, addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f), skipWaiting: () => {}, clients: { claim: async () => {} } }
  // sw.js — классический скрипт без модулей: исполняем его текст с заглушками вместо self, caches и fetch
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- так и задумано: файл, а не модуль
  const run = new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8')) as (...a: unknown[]) => void
  run(self, caches, fetch)
  // ответ — текст файла или 'мимо' (обработчик не ответил: запрос идёт в сеть сам)
  return async (url: string, o: Partial<Req> = {}): Promise<string> => {
    const got: { answer?: Promise<Response> } = {}
    on.fetch!({ request: { url, method: 'GET', cache: 'default', mode: 'cors', ...o }, respondWith: (p: Promise<Response>) => (got.answer = p) })
    return got.answer ? (await got.answer).text() : 'мимо'
  }
}

const current = { [`${SCOPE}__current`]: JSON.stringify({ version: '0.2.7' }) }
const v7 = { [`${SCOPE}index.html`]: '<v7>', [`${SCOPE}build/db.gz`]: 'база', [`${SCOPE}assets/a.js`]: 'a7' }

test('поставленная версия: страница — index.html, ресурсы и ссылка на базу — сами файлы, без сети', async () => {
  const get = worker({ 'satzbau-meta': current, 'satzbau-0.2.7': v7 }, () => null)
  expect(await get(SCOPE, { mode: 'navigate' })).toBe('<v7>')
  expect(await get(`${SCOPE}?x=1#probe`, { mode: 'navigate' })).toBe('<v7>')
  expect(await get(`${SCOPE}build/db.gz`, { mode: 'navigate' })).toBe('база')
  expect(await get(`${SCOPE}assets/a.js?v=1`)).toBe('a7')
})

test('no-store (version.json, установка новой версии), чужой адрес и не GET — мимо service worker', async () => {
  const get = worker({ 'satzbau-meta': current, 'satzbau-0.2.7': v7 }, () => 'сеть')
  expect(await get(`${SCOPE}version.json`, { cache: 'no-store' })).toBe('мимо')
  expect(await get(`${SCOPE}index.html`, { cache: 'no-store' })).toBe('мимо')
  expect(await get('http://x/pawpad/')).toBe('мимо')
  expect(await get(`${SCOPE}assets/a.js`, { method: 'POST' })).toBe('мимо')
})

test('файла нет в версии — сеть; своей версии нет — сеть, без сети — прошлый кэш (workbox)', async () => {
  expect(await worker({ 'satzbau-meta': current, 'satzbau-0.2.7': v7 }, () => 'сеть')(`${SCOPE}assets/b.js`)).toBe('сеть')
  const old = { 'workbox-precache-v2-http://x/satzbau/': { [`${SCOPE}index.html`]: '<wb>' } }
  expect(await worker(old, () => '<сеть>')(SCOPE, { mode: 'navigate' })).toBe('<сеть>')
  expect(await worker(old, () => null)(SCOPE, { mode: 'navigate' })).toBe('<wb>')
})
