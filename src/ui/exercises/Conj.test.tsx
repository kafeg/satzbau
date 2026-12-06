// Данные экрана спряжения: заметка, метка класса, выделенные строки таблицы, лицо разбора (docs/ex-conj.md).
import { isValidElement } from 'react'
import { expect, test } from 'vitest'
import type { Conj as A } from '../../core/exercises/conj.ts'
import { AUFSTEHEN, FAHREN, KOENNEN, LERNEN, SEIN, verb } from '../../core/test-words.ts'
import type { Verb } from '../../core/types.ts'
import { PERSONS } from '../../core/verb.ts'
import { conj } from './Conj.tsx'

const hit = (w: Verb, got: A[], q?: string) => {
  const f = conj.view.facts(w, got, q, 'word').forms
  return isValidElement<{ hit: number[] }>(f) ? f.props.hit : null
}

test('ошибка: чья это форма и какая верная; метка класса; выделено спрошенное лицо', () => {
  const f = conj.view.facts(FAHREN, [{ p: '2s', f: 'fahrt' }], '2s', 'word')
  expect(f.note?.text).toBe('fahrt — это ihr. У du: fährst')
  expect(f.label).toBe('сильный глагол: a → ä у du и er')
  expect(hit(FAHREN, [{ p: '2s', f: 'fahrt' }], '2s')).toEqual([1])
  expect(f.example).toBe('pres:2s')
  expect(conj.view.facts(SEIN, [{ p: '2p', f: 'sind' }], '2p', 'word')).toMatchObject({ note: { text: 'sind — это wir и sie. У ihr: seid' }, label: 'неправильный глагол: формы учат наизусть' })
  expect(conj.view.facts(LERNEN, [{ p: '3s', f: 'lernt' }], '3s', 'word').label).toBeUndefined()
})

test('вставное -e: основа на -t, -d или на согласную + m, n', () => {
  const arbeiten = verb('arbeiten', ['arbeite', 'arbeitest', 'arbeitet', 'arbeiten', 'arbeitet', 'arbeiten'], 'arbeitete', 'gearbeitet')
  expect(conj.view.facts(arbeiten, [{ p: '2s', f: 'arbeitet' }], '2s', 'word').note?.text).toBe('arbeitet — это er и ihr. У du: arbeitest — основа на -t: перед -st вставляется -e')
  const oeffnen = verb('öffnen', ['öffne', 'öffnest', 'öffnet', 'öffnen', 'öffnet', 'öffnen'], 'öffnete', 'geöffnet')
  expect(conj.view.facts(oeffnen, [{ p: '3s', f: 'öffnen' }], '3s', 'word').note?.text).toBe('öffnen — это wir и sie. У er: öffnet — основа на согласную + n: перед -t вставляется -e')
})

test('без ошибки: у отделяемого — куда уходит приставка, у wir и sie — «как инфинитив»', () => {
  expect(conj.view.facts(AUFSTEHEN, [{ p: '3s', f: 'steht auf' }], '3s', 'word').note?.text).toBe('отделяемая приставка: в предложении уходит в конец')
  expect(conj.view.facts(FAHREN, [{ p: '1p', f: 'fahren' }], '1p', 'word').note?.text).toBe('wir fahren — как инфинитив')
  expect(conj.view.facts(FAHREN, [{ p: '2s', f: 'fährst' }], '2s', 'word').note).toBeUndefined()
})

test('все лица: выделены неверные строки, лицо разбора — от lesson.results; все верны — ничего не выделено', () => {
  const bad: A[] = [{ p: '2s', f: 'fahrt' }, { p: '2p', f: 'fährt' }]
  expect(hit(FAHREN, bad, '2s')).toEqual([1, 4])
  expect(conj.view.facts(FAHREN, bad, '2s', 'word').example).toBe('pres:2s')
  const all: A[] = PERSONS.map((p, k) => ({ p, f: FAHREN.pres[k]![0]! }))
  expect(hit(FAHREN, all, '1s')).toEqual([])
  expect(conj.view.facts(FAHREN, all, '1s', 'word').example).toBe('pres:1s')
})

test('у возвратного — слово и озвучка с местоимением, кнопки без него', () => {
  const freuen = verb('freuen', ['freue', 'freust', 'freut', 'freuen', 'freut', 'freuen'], 'freute', 'gefreut', { refl: true })
  expect(conj.view.title(freuen)).toBe('sich freuen')
  expect(conj.view.said(freuen, { p: '2s', f: 'freust' })).toBe('du freust dich')
  expect(conj.view.options(freuen, '2s').map((o) => o.label)).toEqual(['freue', 'freust', 'freut', 'freuen'])
})

test('безличный: в таблице — только спрашиваемые лица, а чья форма — по всем', () => {
  const regnen = verb('regnen', ['regne', 'regnest', 'regnet', 'regnen', 'regnet', 'regnen'], 'regnete', 'geregnet', { asked: ['3s'] })
  const f = conj.view.facts(regnen, [{ p: '3s', f: 'regne' }], '3s', 'word')
  expect(f.note?.text).toBe('regne — это ich. У er: regnet — основа на согласную + n: перед -t вставляется -e')
  expect(isValidElement<{ rows: unknown[] }>(f.forms) && f.forms.props.rows).toHaveLength(1)
})

test('во фразе у отделяемого кнопки — без приставки, ответ — форма целиком', () => {
  expect(conj.view.options(AUFSTEHEN, '2s', 'phrase').map((o) => o.label)).toEqual(['stehe', 'stehst', 'steht', 'stehen'])
  expect(conj.view.options(AUFSTEHEN, '2s', 'phrase').map((o) => o.a.f)).toEqual(['stehe auf', 'stehst auf', 'steht auf', 'stehen auf'])
  expect(conj.view.options(AUFSTEHEN, '2s', 'word').map((o) => o.label)).toEqual(['stehe auf', 'stehst auf', 'steht auf', 'stehen auf'])
})

test('модальные: метка «как у модальных»; во фразе с инфинитивом в конце — где второй глагол', () => {
  const f = conj.view.facts(KOENNEN, [{ p: '2s', f: 'kannst' }], '2s', 'phrase', { de: 'Du kannst gehen.', tr: '', gap: { text: 'kannst', nth: 0 }, word: { text: 'gehen', nth: 0 } })
  expect(f.label).toBe('как у модальных: ich и er — одна форма без окончания (ich kann, er kann)')
  expect(f.note?.text).toBe('второй глагол — в конце предложения, в инфинитиве: gehen')
  // без инфинитива во фразе и вне фразы — только метка
  expect(conj.view.facts(KOENNEN, [{ p: '2s', f: 'kannst' }], '2s', 'word').note).toBeUndefined()
  // ошибка — чья это форма, как у всех
  expect(conj.view.facts(KOENNEN, [{ p: '2s', f: 'kann' }], '2s', 'phrase').note?.text).toBe('kann — это ich и er. У du: kannst')
})
