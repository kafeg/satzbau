import { expect, test } from 'vitest'
import { answerOf } from '../asked.ts'
import { cell } from '../test-words.ts'
import type { Frame } from '../types.ts'
import { cases } from './case.ts'

// «Ich suche einen Pullover.»: пропуск einen, пара ein/einen — у клетки Akkusativ верна вторая
const f: Frame = { id: 't:1', de: 'Ich suche einen Pullover.', tr: 'Я ищу пуловер.', gap: [10, 5], mark: [10, 14], words: [], buttons: ['ein', 'einen'], right: null, why: 0 }

test('верна форма пары по ответу клетки: Akkusativ — вторая, Nominativ — первая; регистр не важен', () => {
  const acc = cell('case', 'acc', [], { answer: 'acc', frames: [f] })
  expect(cases.check(acc, answerOf('t:1', 'einen'), 'word')).toBe(true)
  expect(cases.check(acc, answerOf('t:1', 'ein'), 'word')).toBe(false)
  const nom = cell('case', 'nom', [], { answer: 'nom', frames: [{ ...f, de: 'Ein Pullover ist warm.', gap: [0, 3], mark: [0, 11] }] })
  expect(cases.check(nom, answerOf('t:1', 'Ein'), 'word')).toBe(true)
  expect(cases.check(nom, answerOf('t:1', 'einen'), 'word')).toBe(false)
})
