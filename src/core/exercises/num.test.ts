import { expect, test } from 'vitest'
import type { Num } from '../types.ts'
import { answerOf } from '../asked.ts'
import { results } from '../lesson.ts'
import { ask, check, near, num, valueOf } from './num.ts'

const stage = (id: string, words: [number, string[]][], shown: number[]): Num =>
  ({ id, pos: 'num', lemma: id, text: '', shown, words, n: 0, ru: null, level: 'A1', freq: null, skip: {} })
const TEENS = stage('z:13-19', [[16, ['sechzehn']], [17, ['siebzehn']]], [16])
const TENS = stage('z:20-90', [[60, ['sechzig']], [70, ['siebzig']]], [60])
const UT = stage('z:21-99', [[47, ['siebenundvierzig']], [74, ['vierundsiebzig']], [57, ['siebenundfünfzig']]], [47])
num.use!([TEENS, TENS, UT], [])

test('верно: на слух — цифры, кнопками и письмом — слово любого написания; цифры письмом — нет', () => {
  expect(check(UT, answerOf('47', '47'), 'listen')).toBe(true)
  expect(check(UT, answerOf('47', '74'), 'listen')).toBe(false)
  expect(check(UT, answerOf('47', 'Siebenundvierzig'), 'word+write')).toBe(true)
  expect(check(UT, answerOf('57', 'siebenundfuenfzig'), 'word+write')).toBe(true)
  expect(check(UT, answerOf('47', '47'), 'word+write')).toBe(false)
  expect(check(UT, answerOf('47', 'vierundsiebzig'), 'word')).toBe(false)
})

test('похожие числа: 16 и 60, 47 и 74 — только числа базы', () => {
  expect(near(16)[0]).toBe(60)
  expect(near(60)[0]).toBe(16)
  expect(near(47)[0]).toBe(74)
  expect(near(47).every((n) => valueOf(String(n)) !== undefined)).toBe(true)
  expect(valueOf('sechzig')).toBe(60)
})

test('вопрос: первый — из знакомства, после ошибки — то же число', () => {
  expect(ask(UT, undefined, 0.9)).toBe('47')
  expect(ask(UT, { ok: 0, given: answerOf('74', '47') }, 0.1)).toBe('74')
  expect(['47', '74', '57']).toContain(ask(UT, { ok: 1, given: answerOf('47', '47') }, 0.5))
})

test('ошибка письмом — после неё то же число, как после ошибки кнопками', () => {
  const card = { ex: num, word: UT, fresh: false, q: '57' }
  const [r] = results({ how: 'word+write', cards: [card], retry: false }, ['sechsundfünfzig'])
  expect(r!.ok).toBe(false)
  expect(ask(UT, { ok: 0, given: r!.given }, 0.1)).toBe('57')
})
