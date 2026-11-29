import { expect, test } from 'vitest'
import { due, newer } from './update.ts'

const DAY = 86_400_000
const T = new Date(2026, 10, 29, 10).getTime()

test('сама проверка — только если включена и не чаще раза в сутки', () => {
  expect(due(false, 0, T)).toBe(false)
  expect(due(true, 0, T)).toBe(true)
  expect(due(true, T, T + DAY - 1)).toBe(false)
  expect(due(true, T, T + DAY)).toBe(true)
})

test('часы ушли назад (прошлая проверка «в будущем») — проверка не замолкает', () => {
  expect(due(true, T + 365 * DAY, T)).toBe(true)
})

test('новой считается только большая версия: устаревший version.json не предлагает откат', () => {
  expect(newer('0.2.231', '0.2.230')).toBe(true)
  expect(newer('0.2.1000', '0.2.999')).toBe(true)
  expect(newer('0.3.1', '0.2.999')).toBe(true)
  expect(newer('0.2.229', '0.2.230')).toBe(false)
  expect(newer('0.2.230', '0.2.230')).toBe(false)
})
