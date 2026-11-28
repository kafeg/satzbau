import { gzipSync } from 'node:zlib'
import { afterEach, expect, test, vi } from 'vitest'
import { bytes } from './db.ts'

// ответ сервера потоком по кускам, с заголовками
function serve(body: Uint8Array, headers: Record<string, string>) {
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < body.length; i += 4) c.enqueue(body.slice(i, i + 4))
      c.close()
    },
  })
  vi.stubGlobal('fetch', async () => new Response(stream, { headers }))
}

const track = () => {
  const seen: [number, number | null][] = []
  return { seen, cb: (got: number, total: number | null) => void seen.push([got, total]) }
}

afterEach(() => vi.unstubAllGlobals())

test('размер известен: прогресс по кускам доходит до Content-Length; gzip распаковывается', async () => {
  const raw = new TextEncoder().encode('SQLite format 3 и ещё немного')
  const gz = new Uint8Array(gzipSync(raw))
  serve(gz, { 'Content-Length': String(gz.length) })
  const { seen, cb } = track()
  expect(await bytes('/db.gz', cb)).toEqual(raw)
  expect(seen[0]).toEqual([0, gz.length])
  expect(seen.at(-1)).toEqual([gz.length, gz.length])
  expect(seen.length).toBeGreaterThan(3)
})

test('сервер снял gzip сам (Content-Encoding): размера нет — без процентов, байты как пришли', async () => {
  const raw = new TextEncoder().encode('SQLite format 3')
  serve(raw, { 'Content-Length': '9', 'Content-Encoding': 'gzip' })
  const { seen, cb } = track()
  expect(await bytes('/db.gz', cb)).toEqual(raw)
  expect(seen.every(([, total]) => total === null)).toBe(true)
  expect(seen.at(-1)![0]).toBe(raw.length)
})

test('без Content-Length — без процентов', async () => {
  serve(new Uint8Array([1, 2, 3]), {})
  const { seen, cb } = track()
  await bytes('/db.gz', cb)
  expect(seen.at(-1)).toEqual([3, null])
})
