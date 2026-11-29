import { beforeAll, expect, test } from 'vitest'
import { apply, dueIn, empty, init, isDue, learned, replay, startedToday } from './srs.ts'
import type { Answer } from './types.ts'

const T0 = new Date(2026, 10, 26, 10).getTime()
const DAY = 86_400_000
const a = (word: string, ok: 0 | 1, t = T0): Answer => ({ t, ex: 'gender', word, ok, given: 'm' })

beforeAll(init)

test('ошибка — повтор завтра, верно — позже', () => {
  const m = replay([a('n:Tisch', 0), a('n:Stuhl', 1)])
  expect(dueIn(m, 'gender', 'n:Tisch', T0)).toBe(1)
  expect(dueIn(m, 'gender', 'n:Stuhl', T0)).toBeGreaterThan(1)
  expect(isDue(m, 'gender', 'n:Tisch', T0)).toBe(false)
  expect(isDue(m, 'gender', 'n:Tisch', T0 + DAY)).toBe(true)
  expect(dueIn(m, 'gender', 'n:Bett', T0)).toBeNull()
})

test('ответ поверх даёт то же, что проигрыш журнала', () => {
  const xs = [a('n:Tisch', 0), a('n:Stuhl', 1), a('n:Tisch', 1, T0 + DAY), a('n:Stuhl', 1, T0 + 5 * DAY)]
  let m = empty()
  for (const x of xs) m = apply(m, x)
  expect(m).toEqual(replay(xs))
})

test('новые считаются по дню первого ответа', () => {
  const m = replay([a('n:Tisch', 1), a('n:Stuhl', 0), a('n:Tisch', 1, T0 + DAY)])
  expect(startedToday(m, 'gender', T0)).toBe(2)
  expect(startedToday(m, 'gender', T0 + DAY)).toBe(0)
})

test('выучено — интервал от трёх недель', () => {
  let t = T0
  const xs: Answer[] = []
  let m = empty()
  while (!learned(m, 'gender', 'n:Tisch') && xs.length < 10) {
    const x = a('n:Tisch', 1, t)
    xs.push(x)
    m = apply(m, x)
    t += (dueIn(m, 'gender', 'n:Tisch', t) ?? 1) * DAY
  }
  expect(learned(m, 'gender', 'n:Tisch')).toBe(true)
  expect(xs.length).toBeGreaterThan(1)
})

test('ошибка у карточки с историей — повтор через 1–2 дня, не в тот же день (docs/app.md, «Повторы»)', () => {
  // верно, верно, через 16 дней — неверно: FSRS даёт устойчивость ≈ 2 дня
  let t = T0
  const xs: Answer[] = []
  for (const ok of [1, 1] as const) {
    xs.push(a('n:Tisch', ok, t))
    t += (dueIn(replay(xs), 'gender', 'n:Tisch', t) ?? 1) * DAY
  }
  const after = (gap: number) => dueIn(replay([...xs, a('n:Tisch', 0, t + gap * DAY)]), 'gender', 'n:Tisch', t + gap * DAY)
  expect([after(0), after(4)]).toEqual([2, 2])
  // первая ошибка — завтра
  expect(dueIn(replay([a('n:Bett', 0)]), 'gender', 'n:Bett', T0)).toBe(1)
  for (const g of [0, 1, 4, 10, 30]) expect(after(g)).toBeGreaterThanOrEqual(1)
  for (const g of [0, 1, 4, 10, 30]) expect(after(g)).toBeLessThanOrEqual(2)
})
