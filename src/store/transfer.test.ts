import { expect, test } from 'vitest'
import { parse } from './transfer.ts'

const file = (answers: unknown[]) => new File([JSON.stringify({ format: 1, app: 'satzbau', saved: '', answers })], 'x.json')
const a = { t: 1, ex: 'gender', word: 'n:Tisch', ok: 1, given: 'm' }

test('старый журнал: раскладка, записанная как sort, читается как board; неизвестная подача — основная', async () => {
  const back = await parse(file([{ ...a, how: 'sort' }, { ...a, how: 'phrase' }, { ...a, how: 'xyz' }, a]))
  expect(back.map((x) => x.how)).toEqual(['board', 'phrase', undefined, undefined])
  expect(back[2]).toEqual(a)
})
