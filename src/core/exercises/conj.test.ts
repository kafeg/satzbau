import { expect, test } from 'vitest'
import { AUFSTEHEN, BACKEN, FAHREN, GEHEN, HABEN, KOENNEN, LERNEN, SEIN, verb } from '../test-words.ts'
import { PERSONS } from '../verb.ts'
import { ask, conj, order, personOf, weight } from './conj.ts'

const share = (w: typeof FAHREN, n = 1200) => {
  const c = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const p = ask(w, undefined, i / n)
    c.set(p, (c.get(p) ?? 0) + 1)
  }
  return c
}

test('лицо: все шесть; du и er чаще; wir и sie, где форма — инфинитив, реже; у sein — обычно', () => {
  const c = share(FAHREN)
  expect([...c.keys()].sort()).toEqual([...PERSONS].sort())
  expect(c.get('2s')!).toBeGreaterThan(c.get('1s')!)
  expect(c.get('3s')!).toBeGreaterThan(c.get('2p')!)
  expect(c.get('1p')!).toBeLessThan(c.get('1s')!)
  expect(c.get('3p')!).toBeLessThan(c.get('2p')!)
  expect(weight(SEIN, '1p')).toBe(weight(SEIN, '1s'))
  expect(weight(AUFSTEHEN, '3p')).toBeLessThan(weight(AUFSTEHEN, '2p'))
})

test('лицо детерминировано: та же случайность — то же лицо', () => {
  expect(ask(FAHREN, undefined, 0.42)).toBe(ask(FAHREN, undefined, 0.42))
  expect(ask(FAHREN, undefined, 0)).toBe('1s')
  expect(ask(FAHREN, undefined, 0.9999)).toBe('3p')
})

test('после ошибки — то же лицо; после верного — снова по весам; старая запись без лица — по весам', () => {
  expect(ask(FAHREN, { ok: 0, given: '2p:fährt' }, 0)).toBe('2p')
  // раскладка «все лица»: неверные строки через пробел — первое из них
  expect(ask(FAHREN, { ok: 0, given: '3s:fahrt 2p:fährt' }, 0)).toBe('3s')
  expect(ask(FAHREN, { ok: 1, given: '2p:fahrt' }, 0)).toBe('1s')
  expect(ask(FAHREN, { ok: 0, given: 'fährst' }, 0)).toBe('1s')
  expect(personOf('fährst')).toBeNull()
})

test('у безличного — только лица с формой', () => {
  const hageln = verb('hageln', ['', '', 'hagelt', '', '', ''], 'hagelte', 'gehagelt')
  expect([...share(hageln, 50).keys()]).toEqual(['3s'])
  expect(conj.fits(hageln)).toBe(true)
  expect(conj.asks!(hageln)).toEqual(['3s'])
})

test('проверка — по форме лица: оба варианта засчитываются, форма другого лица — нет', () => {
  expect(conj.check(BACKEN, { p: '2s', f: 'backst' })).toBe(true)
  expect(conj.check(BACKEN, { p: '2s', f: 'bäckst' })).toBe(true)
  expect(conj.check(FAHREN, { p: '2s', f: 'fahrt' })).toBe(false)
  // wir и sie одной формой: верна для обоих
  expect(conj.check(FAHREN, { p: '3p', f: 'fahren' })).toBe(true)
  expect(conj.key({ p: '2s', f: 'fährst' })).toBe('2s:fährst')
})

test('порядок новых: sein, haben, неправильные, слабые и без смены гласной, со сменой гласной', () => {
  const ws = [FAHREN, LERNEN, GEHEN, KOENNEN, HABEN, SEIN]
  expect([...ws].sort((a, b) => order(a) - order(b)).map((w) => w.lemma)).toEqual(['sein', 'haben', 'können', 'lernen', 'gehen', 'fahren'])
})

test('упражнение берёт только глаголы', () => {
  expect(conj.fits(FAHREN)).toBe(true)
  expect(conj.fits({ ...FAHREN, skip: { conj: 'причина' } })).toBe(false)
})
