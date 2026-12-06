import { expect, test } from 'vitest'
import { DEFAULTS, SPEC, parse } from './settings.ts'

test('значения по умолчанию — из описания: 20 новых, 10 карточек, все подачи, «послушать», тема авто, автопроверка выкл.', () => {
  expect(DEFAULTS).toEqual({
    perDay: 20, size: 10, vary: ['phrase', 'board'], write: true, speak: true, say: true, voice: '', scheme: 'auto', keys: true, autoCheck: false,
    module: 1, scores: {}, said: false, version: '', checked: 0, failed: 0,
  })
  expect(parse(undefined)).toEqual(DEFAULTS)
})

test('значение по умолчанию допустимо у каждой настройки', () => {
  for (const [k, s] of Object.entries(SPEC)) expect([k, s.read(s.def)]).toEqual([k, s.def])
})

test('неизвестное или битое значение — по умолчанию, остальное сохраняется', () => {
  const p = parse({ perDay: 25, size: 15, vary: ['board', 'x'], scheme: 'sepia', say: 'no', module: 0, checked: 'вчера', keys: false, lost: 1 })
  // в списке подач неизвестное отбрасывается, известное остаётся
  expect(p).toEqual({ ...DEFAULTS, size: 15, keys: false, vary: ['board'] })
  expect(parse({ vary: ['board'] }).vary).toEqual(['board'])
  expect(parse({ vary: 'board' }).vary).toEqual(['phrase', 'board'])
  expect(parse({ vary: [] }).vary).toEqual([])
  expect(parse('{')).toEqual(DEFAULTS)
  // итоги модулей: битая запись — всё по умолчанию
  expect([parse({ scores: { m1: [3, 5] } }).scores, parse({ scores: { m1: [3] } }).scores]).toEqual([{ m1: [3, 5] }, {}])
  expect([parse({ module: 3 }).module, parse({ module: 1.5 }).module, parse({ module: '2' }).module]).toEqual([3, 1, 1])
})

test('списки не общие с описанием: правка настроек не меняет значения по умолчанию', () => {
  const p = parse({})
  p.vary.pop()
  expect(parse({}).vary).toEqual(['phrase', 'board'])
  expect(DEFAULTS.vary).not.toBe(SPEC.vary.def)
})
