// Данные экрана Präteritum: вопрос с меткой времени, заметка при ошибке, таблица лиц, пример (docs/ex-pret.md).
import { isValidElement } from 'react'
import { expect, test } from 'vitest'
import { SEIN } from '../../core/test-words.ts'
import { pret } from './Pret.tsx'

const WAR = { ...SEIN, past: [['war'], ['warst'], ['war'], ['waren'], ['wart'], ['waren']], preterite: true }

test('вопрос — лицо с меткой времени, кнопки — формы Präteritum', () => {
  expect(pret.view.ask(WAR, '2s')).toBe('du …? · Präteritum')
  expect(pret.view.options(WAR, '2s').map((o) => o.label)).toEqual(['war', 'warst', 'waren', 'wart'])
  expect(pret.view.said(WAR, { p: '2p', f: 'wart' })).toBe('ihr wart')
})

test('ошибка: чья это форма, а Präsens — что это Präsens; таблица выделяет неверное лицо; пример — past', () => {
  const f = pret.view.facts(WAR, [{ p: '2p', f: 'waren' }], '2p', 'word')
  expect(f.note?.text).toBe('waren — это wir и sie. У ihr: wart')
  expect(isValidElement<{ hit: number[]; rows: unknown[] }>(f.forms) && f.forms.props.hit).toEqual([4])
  expect(f.example).toBe('past:2p')
  expect(pret.view.facts(WAR, [{ p: '2s', f: 'bist' }], '2s', 'word').note?.text).toBe('bist — это Präsens. У du: warst')
  expect(pret.view.facts(WAR, [{ p: '2s', f: 'warst' }], '2s', 'word').note).toBeUndefined()
})
