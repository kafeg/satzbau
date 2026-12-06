import { expect, test } from 'vitest'
import { FAHREN, SEIN } from '../test-words.ts'
import { PERSONS } from '../verb.ts'
import { ask, pret } from './pret.ts'

const WAR = { ...SEIN, past: [['war'], ['warst'], ['war'], ['waren'], ['wart'], ['waren']], preterite: true }

test('берёт только глаголы с Präteritum в разговоре (Verb.preterite) и с формами лиц', () => {
  expect(pret.fits(WAR)).toBe(true)
  expect(pret.fits(SEIN)).toBe(false)
  expect(pret.fits({ ...FAHREN, preterite: true, past: [[], [], [], [], [], []] })).toBe(false)
  expect(pret.fits({ ...WAR, skip: { pret: 'причина' } })).toBe(false)
  expect(pret.asks!(WAR)).toEqual([...PERSONS])
})

test('лицо: все шесть, du и ihr чаще (у ich и er, у wir и sie — одна форма); после ошибки — то же', () => {
  const c = new Map<string, number>()
  for (let i = 0; i < 800; i++) c.set(ask(WAR, undefined, i / 800), (c.get(ask(WAR, undefined, i / 800)) ?? 0) + 1)
  expect([...c.keys()].sort()).toEqual([...PERSONS].sort())
  expect(c.get('2s')!).toBeGreaterThan(c.get('1s')!)
  expect(c.get('2p')!).toBeGreaterThan(c.get('3p')!)
  expect(ask(WAR, { ok: 0, given: '2p:waren' }, 0)).toBe('2p')
  expect(ask(WAR, undefined, 0.5, ['3s'])).toBe('3s')
})

test('проверка и письмо — по формам Präteritum: Präsens не засчитывается', () => {
  expect(pret.check(WAR, { p: '2s', f: 'warst' }, 'word')).toBe(true)
  expect(pret.check(WAR, { p: '2s', f: 'bist' }, 'word')).toBe(false)
  expect(pret.check(WAR, { p: '1s', f: 'war' }, 'word')).toBe(true)
  expect(pret.text!.read(WAR, 'du warst', '2s', 'word+speak')).toEqual({ p: '2s', f: 'warst' })
  expect(pret.text!.read(WAR, 'waren', '2p', 'word+write')).toEqual({ p: '2p', f: 'waren' })
  expect(pret.text!.forms(WAR, '2p', 'word+write')).toEqual(['wart'])
})
