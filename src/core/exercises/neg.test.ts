import { beforeAll, expect, test } from 'vitest'
import { overview, steps } from '../lesson.ts'
import { init, replay } from '../srs.ts'
import { cell, noun } from '../test-words.ts'
import type { Answer } from '../types.ts'
import { words as wordsEx } from './words.ts'
import { answerOf } from '../asked.ts'
import { READY, ask } from '../cell.ts'
import { neg } from './neg.ts'

const T0 = new Date(2026, 11, 2, 10).getTime()
const ws = Array.from({ length: 8 }, (_, i) => noun(`W${i}`, ['m'], { ru: `с${i}` }))
const kein = cell('neg', 'kein', ws.map((w) => w.id))
const met = (n: number): Answer[] => ws.slice(0, n).map((w, i) => ({ t: T0 + i, ex: 'words', word: w.id, ok: 0, given: '', how: 'intro' }))

beforeAll(init)

test('ответ — нажатая кнопка, вопрос — фраза: «t:4|kein»', () => {
  expect(neg.check(kein, answerOf('t:4', 'kein'), 'word')).toBe(true)
  expect(neg.check(kein, answerOf('t:4', 'nicht'), 'word')).toBe(false)
})

test('клетка — только когда фраз из слов, прошедших вход, не меньше READY; вопрос — среди них', () => {
  const known = (n: number) => (id: string) => ws.slice(0, n).some((w) => w.id === id)
  expect(neg.ready!(kein, known(READY - 1))).toEqual([])
  expect(neg.ready!(kein, known(READY))).toEqual(['t:0', 't:1', 't:2'])
  const all = [...ws, kein]
  const at = (n: number) => overview(all, all, [wordsEx, neg], replay(met(n)), T0 + 60_000, 30)
  expect(at(READY - 1).fresh.some((c) => c.word === kein)).toBe(false)
  const c = at(READY + 2).fresh.find((x) => x.word === kein)!
  expect(c.open).toEqual(['t:0', 't:1', 't:2', 't:3', 't:4'])
  // вопрос после знакомства — не фраза знакомства
  const [s] = steps([c], replay(met(READY + 2)), () => true, [], () => 0.1)
  expect(['t:3', 't:4']).toContain(s!.cards[0]!.q)
})

test('после ошибки — та же фраза, даже вне можно; иначе — не прошлая и не со знакомства', () => {
  const only = ['t:0', 't:3', 't:5']
  expect(ask(kein, { ok: 0, given: answerOf('t:7', 'nicht') }, 0.5, only)).toBe('t:7')
  for (const r of [0, 0.5, 0.99]) expect(ask(kein, { ok: 1, given: answerOf('t:3', 'kein') }, r, only)).toBe('t:5')
  // других нет — та же
  expect(ask(kein, { ok: 1, given: answerOf('t:0', 'kein') }, 0.5, ['t:0'])).toBe('t:0')
})
