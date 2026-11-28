import { expect, test } from 'vitest'
import { due } from './update.ts'

const DAY = 86_400_000
const T = new Date(2026, 10, 29, 10).getTime()

test('сама проверка — только если включена и не чаще раза в сутки', () => {
  expect(due(false, 0, T)).toBe(false)
  expect(due(true, 0, T)).toBe(true)
  expect(due(true, T, T + DAY - 1)).toBe(false)
  expect(due(true, T, T + DAY)).toBe(true)
})
