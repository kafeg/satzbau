import { expect, test } from 'vitest'
import { keysOf } from './speech.ts'

test('запись: текст целиком или «артикль слово», если есть обе; иначе голос системы', () => {
  const has = (k: string) => ['der', 'Freund', 'guten Morgen', 'a'].includes(k)
  expect(keysOf('guten Morgen', has)).toEqual(['guten Morgen'])
  expect(keysOf('der Freund', has)).toEqual(['der', 'Freund'])
  expect(keysOf('die Freundin', has)).toBeNull()
  expect(keysOf('der Freund, die Freunde', has)).toBeNull()
  expect(keysOf('a', has)).toEqual(['a'])
})
