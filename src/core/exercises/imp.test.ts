import { expect, test } from 'vitest'
import { AUFSTEHEN, FAHREN, GEBEN, KOENNEN, SEIN, verb } from '../test-words.ts'
import { ask, duStem, full, imp, impOptions, read, rest } from './imp.ts'

const AGAIN = { ok: 1 as const, given: 'du:x' }

test('кому: du чаще всего, ihr и Sie реже; после ошибки — то же лицо; среди only', () => {
  const c = new Map<string, number>()
  for (let i = 0; i < 500; i++) c.set(ask(FAHREN, AGAIN, i / 500), (c.get(ask(FAHREN, AGAIN, i / 500)) ?? 0) + 1)
  expect(c.get('du')).toBe(300)
  expect(c.get('ihr')).toBe(100)
  expect(c.get('Sie')).toBe(100)
  expect(ask(FAHREN, { ok: 0, given: 'Sie:fahr' }, 0)).toBe('Sie')
  expect(ask(FAHREN, AGAIN, 0, ['ihr'])).toBe('ihr')
})

test('варианты: глагол трёх лиц и Präsens du; верна любая форма лица', () => {
  expect(impOptions(FAHREN)).toEqual(['fahr', 'fahrt', 'fahren', 'fährst'])
  expect(impOptions(AUFSTEHEN)).toEqual(['steh', 'steht', 'stehen', 'stehst'])
  expect(impOptions(SEIN)).toEqual(['sei', 'seid', 'seien', 'bist'])
  expect(imp.check(FAHREN, { p: 'du', f: 'fahre' }, 'word')).toBe(true)
  expect(imp.check(FAHREN, { p: 'du', f: 'fährst' }, 'word')).toBe(false)
  expect(imp.check(GEBEN, { p: 'Sie', f: 'geben' }, 'word')).toBe(true)
})

test('какие глаголы: с Imperativ, не безличные, не в skip', () => {
  expect(imp.fits(FAHREN)).toBe(true)
  expect(imp.fits(KOENNEN)).toBe(false)
  expect(imp.fits({ ...FAHREN, asked: ['3s'] })).toBe(false)
  expect(imp.fits({ ...FAHREN, skip: { imp: 'нет' } })).toBe(false)
})

test('вокруг глагола: приставка, Sie, возвратное местоимение', () => {
  expect(rest(FAHREN, 'du')).toBe('')
  expect(rest(AUFSTEHEN, 'du')).toBe('auf')
  expect(rest(AUFSTEHEN, 'Sie')).toBe('Sie auf')
  const anziehen = verb('anziehen', ['ziehe an', 'ziehst an', 'zieht an', 'ziehen an', 'zieht an', 'ziehen an'], 'zog an', 'angezogen', {
    refl: true, imp: [['zieh an'], ['zieht an'], ['ziehen Sie an']] })
  expect(full(anziehen, 'du', 'zieh an')).toBe('zieh dich an')
  expect(full(anziehen, 'Sie', 'ziehen Sie an')).toBe('ziehen Sie sich an')
})

test('письмом: глагол или форма целиком; чужое лицо и Präsens — их глагол', () => {
  expect(imp.text!.forms(AUFSTEHEN, 'du', 'word+write')).toEqual(['steh', 'stehe'])
  expect(read(AUFSTEHEN, 'steh auf', 'du')).toEqual({ p: 'du', f: 'steh' })
  expect(read(GEBEN, 'Geben Sie', 'Sie')).toEqual({ p: 'Sie', f: 'geben' })
  expect(read(GEBEN, 'gebt', 'du')).toEqual({ p: 'du', f: 'gebt' })
  expect(read(FAHREN, 'faehrst', 'du')).toEqual({ p: 'du', f: 'fährst' })
  expect(read(FAHREN, 'fähr', 'du')).toEqual({ p: 'du', f: 'fähr' })
})

test('основа du по Präsens — как du_stem в tools/lib/hints.py', () => {
  expect(duStem(GEBEN)).toBe('gib')
  expect(duStem(verb('lesen', ['lese', 'liest', 'liest', 'lesen', 'lest', 'lesen'], 'las', 'gelesen'))).toBe('lies')
  expect(duStem(verb('arbeiten', ['arbeite', 'arbeitest', 'arbeitet', 'arbeiten', 'arbeitet', 'arbeiten'], 'arbeitete', 'gearbeitet'))).toBe('arbeit')
})
