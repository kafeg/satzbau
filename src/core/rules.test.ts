import { expect, test } from 'vitest'
import { level, percent } from './rules.ts'

test('уровень по доле', () => {
  expect([1, 0.95, 0.949, 0.8, 0.79, 0.6, 0.599].map(level)).toEqual(['правило', 'правило', 'чаще всего', 'чаще всего', 'часто', 'часто', 'редко'])
})

test('проценты без лишней точности, с запятой; «100%» — только у 100%', () => {
  expect([1, 0.996, 0.99, 0.874, 0.599].map(percent)).toEqual(['100%', '99,6%', '99%', '87%', '59%'])
  // pres-2p: 13466 из 13472 — не «100.0%»
  expect(percent(13466 / 13472)).toBe('99,9%')
  for (let n = 1; n <= 20000; n += 7) expect(percent((n - 1) / n)).not.toMatch(/^100|\./)
})
