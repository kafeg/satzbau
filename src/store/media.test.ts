import { expect, test } from 'vitest'
import { clip, parse } from './media.ts'

// пакет как пишет tools/lib/media.py: длина заголовка, заголовок JSON, записи подряд
function pack(clips: Record<string, number[]>): ArrayBuffer {
  const keys: Record<string, [number, number]> = {}
  let at = 0
  for (const [k, b] of Object.entries(clips)) {
    keys[k] = [at, b.length]
    at += b.length
  }
  const head = new TextEncoder().encode(JSON.stringify({ keys }))
  const out = new Uint8Array(4 + head.length + at)
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  out.set(Object.values(clips).flat(), 4 + head.length)
  return out.buffer
}

test('пакет записей: ключ — его байты, копией; нет ключа — null', () => {
  const p = parse(pack({ Freund: [1, 2, 3], ä: [9] }))
  expect([...new Uint8Array(clip(p, 'Freund')!)]).toEqual([1, 2, 3])
  expect([...new Uint8Array(clip(p, 'ä')!)]).toEqual([9])
  expect(clip(p, 'Feind')).toBeNull()
  expect(clip(p, 'Freund')).not.toBe(clip(p, 'Freund'))
})
