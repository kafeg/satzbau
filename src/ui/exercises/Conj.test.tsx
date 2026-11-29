// Данные экрана спряжения: заметка, метка класса, выделенные строки таблицы, лицо разбора (docs/ex-conj.md).
import { isValidElement } from 'react'
import { expect, test } from 'vitest'
import type { Conj as A } from '../../core/exercises/conj.ts'
import { AUFSTEHEN, FAHREN, LERNEN, SEIN, verb } from '../../core/test-words.ts'
import type { Verb } from '../../core/types.ts'
import { PERSONS } from '../../core/verb.ts'
import { conj } from './Conj.tsx'

const hit = (w: Verb, got: A[], q?: string) => {
  const f = conj.facts(w, got, q, 'word').forms
  return isValidElement<{ hit: number[] }>(f) ? f.props.hit : null
}

test('ошибка: чья это форма и какая верная; метка класса; выделено спрошенное лицо', () => {
  const f = conj.facts(FAHREN, [{ p: '2s', f: 'fahrt' }], '2s', 'word')
  expect(f.note?.text).toBe('fahrt — это ihr. У du: fährst')
  expect(f.label).toBe('сильный глагол: a → ä у du и er')
  expect(hit(FAHREN, [{ p: '2s', f: 'fahrt' }], '2s')).toEqual([1])
  expect(f.morph).toContain('Person=2')
  expect(conj.facts(SEIN, [{ p: '2p', f: 'sind' }], '2p', 'word')).toMatchObject({ note: { text: 'sind — это wir и sie. У ihr: seid' }, label: 'неправильный глагол: формы учат наизусть' })
  expect(conj.facts(LERNEN, [{ p: '3s', f: 'lernt' }], '3s', 'word').label).toBeUndefined()
})

test('вставное -e: основа на -t, -d или на согласную + m, n', () => {
  const arbeiten = verb('arbeiten', ['arbeite', 'arbeitest', 'arbeitet', 'arbeiten', 'arbeitet', 'arbeiten'], 'arbeitete', 'gearbeitet')
  expect(conj.facts(arbeiten, [{ p: '2s', f: 'arbeitet' }], '2s', 'word').note?.text).toBe('arbeitet — это er и ihr. У du: arbeitest — основа на -t: перед -st вставляется -e')
  const oeffnen = verb('öffnen', ['öffne', 'öffnest', 'öffnet', 'öffnen', 'öffnet', 'öffnen'], 'öffnete', 'geöffnet')
  expect(conj.facts(oeffnen, [{ p: '3s', f: 'öffnen' }], '3s', 'word').note?.text).toBe('öffnen — это wir и sie. У er: öffnet — основа на согласную + n: перед -t вставляется -e')
})

test('без ошибки: у отделяемого — куда уходит приставка, у wir и sie — «как инфинитив»', () => {
  expect(conj.facts(AUFSTEHEN, [{ p: '3s', f: 'steht auf' }], '3s', 'word').note?.text).toBe('отделяемая приставка: в предложении уходит в конец')
  expect(conj.facts(FAHREN, [{ p: '1p', f: 'fahren' }], '1p', 'word').note?.text).toBe('wir fahren — как инфинитив')
  expect(conj.facts(FAHREN, [{ p: '2s', f: 'fährst' }], '2s', 'word').note).toBeUndefined()
})

test('все лица: выделены неверные строки, лицо разбора — от lesson.results; все верны — ничего не выделено', () => {
  const bad: A[] = [{ p: '2s', f: 'fahrt' }, { p: '2p', f: 'fährt' }]
  expect(hit(FAHREN, bad, '2s')).toEqual([1, 4])
  expect(conj.facts(FAHREN, bad, '2s', 'word').morph).toContain('Person=2')
  const all: A[] = PERSONS.map((p, k) => ({ p, f: FAHREN.pres[k]![0]! }))
  expect(hit(FAHREN, all, '1s')).toEqual([])
  expect(conj.facts(FAHREN, all, '1s', 'word').morph).toContain('Person=1')
})

test('у возвратного — слово и озвучка с местоимением, кнопки без него', () => {
  const freuen = verb('freuen', ['freue', 'freust', 'freut', 'freuen', 'freut', 'freuen'], 'freute', 'gefreut', { refl: true })
  expect(conj.title(freuen)).toBe('sich freuen')
  expect(conj.said(freuen, { p: '2s', f: 'freust' })).toBe('du freust dich')
  expect(conj.options(freuen, '2s').map((o) => o.label)).toEqual(['freue', 'freust', 'freut', 'freuen'])
})

test('безличный: в таблице — только спрашиваемые лица, а чья форма — по всем', () => {
  const regnen = verb('regnen', ['regne', 'regnest', 'regnet', 'regnen', 'regnet', 'regnen'], 'regnete', 'geregnet', { asked: ['3s'] })
  const f = conj.facts(regnen, [{ p: '3s', f: 'regne' }], '3s', 'word')
  expect(f.note?.text).toBe('regne — это ich. У er: regnet — основа на согласную + n: перед -t вставляется -e')
  expect(isValidElement<{ rows: unknown[] }>(f.forms) && f.forms.props.rows).toHaveLength(1)
})
