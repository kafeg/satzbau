import { expect, test } from 'vitest'
import { AUFSTEHEN, BACKEN, FAHREN, KOENNEN, SEIN, verb } from '../test-words.ts'
import { PERSONS, modal } from '../verb.ts'
import { ask, conj, personOf, weight } from './conj.ts'

// повтор (ответ уже был, верный): все лица по весам
const AGAIN = { ok: 1 as const, given: '1s:x' }
const share = (w: typeof FAHREN, n = 1200, last: { ok: 0 | 1; given: string } | null = AGAIN) => {
  const c = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const p = ask(w, last ?? undefined, i / n)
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
  expect(ask(FAHREN, AGAIN, 0.42)).toBe(ask(FAHREN, AGAIN, 0.42))
  expect(ask(FAHREN, AGAIN, 0)).toBe('1s')
  expect(ask(FAHREN, AGAIN, 0.9999)).toBe('3p')
})

test('первый показ: без лиц, где форма — инфинитив; du и er чаще; у неправильного — все лица', () => {
  const c = share(FAHREN, 1200, null)
  expect([...c.keys()].sort()).toEqual(['1s', '2p', '2s', '3s'])
  expect(c.get('2s')!).toBeGreaterThan(c.get('1s')!)
  expect([...share(AUFSTEHEN, 1200, null).keys()]).not.toContain('3p')
  expect([...share(SEIN, 1200, null).keys()].sort()).toEqual([...PERSONS].sort())
})

test('после ошибки — то же лицо; после верного — снова по весам; старая запись без лица — по весам', () => {
  expect(ask(FAHREN, { ok: 0, given: '2p:fährt' }, 0)).toBe('2p')
  // раскладка «все лица»: неверные строки через пробел — первое из них
  expect(ask(FAHREN, { ok: 0, given: '3s:fahrt 2p:fährt' }, 0)).toBe('3s')
  expect(ask(FAHREN, { ok: 1, given: '2p:fahrt' }, 0)).toBe('1s')
  expect(ask(FAHREN, { ok: 0, given: 'fährst' }, 0)).toBe('1s')
  // разделитель неверных строк раньше был пробел: лицо всё равно первое
  expect(personOf('2s:stehst auf 2p:steht auf')).toBe('2s')
  expect(personOf('2s:stehst auf,2p:steht auf')).toBe('2s')
  expect(personOf('fährst')).toBeNull()
})

test('у безличного — только лица из фраз (Verb.asked), у глагола без форм лица — только лица с формой', () => {
  const regnen = verb('regnen', ['regne', 'regnest', 'regnet', 'regnen', 'regnet', 'regnen'], 'regnete', 'geregnet', { asked: ['3s'] })
  expect([...share(regnen, 50).keys()]).toEqual(['3s'])
  expect(conj.asks!(regnen)).toEqual(['3s'])
  const nur3 = verb('x', ['', '', 'xt', '', '', 'xen'], 'xte', 'gext')
  expect(conj.asks!(nur3)).toEqual(['3s', '3p'])
  expect(conj.fits(nur3)).toBe(true)
})

test('проверка — по форме лица: оба варианта засчитываются, форма другого лица — нет', () => {
  expect(conj.check(BACKEN, { p: '2s', f: 'backst' }, 'word')).toBe(true)
  expect(conj.check(BACKEN, { p: '2s', f: 'bäckst' }, 'word')).toBe(true)
  expect(conj.check(FAHREN, { p: '2s', f: 'fahrt' }, 'word')).toBe(false)
  // wir и sie одной формой: верна для обоих
  expect(conj.check(FAHREN, { p: '3p', f: 'fahren' }, 'word')).toBe(true)
  expect(conj.key({ p: '2s', f: 'fährst' })).toBe('2s:fährst')
})

test('упражнение берёт только глаголы', () => {
  expect(conj.fits(FAHREN)).toBe(true)
  expect(conj.fits({ ...FAHREN, skip: { conj: 'причина' } })).toBe(false)
})

test('письмом: написанное — форма лица; ae = ä; чужая форма — её лицо; у возвратного можно с местоимением', () => {
  expect(conj.check(FAHREN, conj.text!.read(FAHREN, 'faehrst', '2s', 'word+write'), 'word+write')).toBe(true)
  expect(conj.text!.read(FAHREN, 'faehrst', '2s', 'word+write')).toEqual({ p: '2s', f: 'fährst' })
  expect(conj.text!.read(FAHREN, 'fahrt', '2s', 'word+write')).toEqual({ p: '2s', f: 'fahrt' })
  expect(conj.check(FAHREN, conj.text!.read(FAHREN, 'fahrst', '2s', 'word+write'), 'word+write')).toBe(false)
  expect(conj.check(BACKEN, conj.text!.read(BACKEN, 'bäckst', '2s', 'word+write'), 'word+write')).toBe(true)
  expect(conj.check(AUFSTEHEN, conj.text!.read(AUFSTEHEN, 'stehst  auf', '2s', 'word+write'), 'word+write')).toBe(true)
  const freuen = { ...verb('freuen', ['freue', 'freust', 'freut', 'freuen', 'freut', 'freuen'], 'freute', 'gefreut'), refl: true }
  expect(conj.check(freuen, conj.text!.read(freuen, 'freust dich', '2s', 'word+write'), 'word+write')).toBe(true)
  expect(conj.check(freuen, conj.text!.read(freuen, 'freust', '2s', 'word+write'), 'word+write')).toBe(true)
  expect(conj.check(freuen, conj.text!.read(freuen, 'freust mich', '2s', 'word+write'), 'word+write')).toBe(false)
  expect(conj.text!.forms(FAHREN, '2s', 'word+write')).toEqual(['fährst'])
})

test('голосом: местоимение вопроса можно сказать — в начале или в конце; чужое местоимение — не убирается', () => {
  const say = (t: string, q = '2s') => conj.text!.read(FAHREN, t, q, 'word+speak')
  expect(say('Du fährst')).toEqual({ p: '2s', f: 'fährst' })
  expect(say('fährst du')).toEqual({ p: '2s', f: 'fährst' })
  expect(conj.check(FAHREN, say('ich fährst'), 'word+speak')).toBe(false)
  expect(conj.check(FAHREN, say('Fahre fährst'), 'word+speak')).toBe(false)
  expect(say('sie fahren', '3p')).toEqual({ p: '3p', f: 'fahren' })
  // письмом местоимение не убирается: «du fährst» полем — не форма
  expect(conj.check(FAHREN, conj.text!.read(FAHREN, 'du fährst', '2s', 'word+write'), 'word+write')).toBe(false)
})

test('во фразе у отделяемого — основа: приставка уже в конце фразы; в журнал — форма целиком', () => {
  expect(conj.text!.read(AUFSTEHEN, 'stehst', '2s', 'phrase+write')).toEqual({ p: '2s', f: 'stehst auf' })
  expect(conj.check(AUFSTEHEN, conj.text!.read(AUFSTEHEN, 'stehst auf', '2s', 'phrase+write'), 'phrase+write')).toBe(true)
  expect(conj.text!.read(AUFSTEHEN, 'steht', '2s', 'phrase+speak')).toEqual({ p: '2s', f: 'steht auf' })
  expect(conj.text!.forms(AUFSTEHEN, '2s', 'phrase+write')).toEqual(['stehst'])
  // вне фразы основа — не ответ: приставку надо написать
  expect(conj.check(AUFSTEHEN, conj.text!.read(AUFSTEHEN, 'stehst', '2s', 'word+write'), 'word+write')).toBe(false)
  expect(conj.text!.forms(AUFSTEHEN, '2s', 'word+write')).toEqual(['stehst auf'])
})

test('как у модальных — по формам: ich и er одной формой', () => {
  expect(modal(KOENNEN)).toBe(true)
  expect(modal(verb('wissen', ['weiß', 'weißt', 'weiß', 'wissen', 'wisst', 'wissen'], 'wusste', 'gewusst'))).toBe(true)
  expect(modal(SEIN)).toBe(false)
  expect(modal(FAHREN)).toBe(false)
  expect(modal(AUFSTEHEN)).toBe(false)
})
