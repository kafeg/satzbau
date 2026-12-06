// Данные экрана Perfekt: строка вопроса от подачи, кнопки во фразе, заметка, таблица, какие правила (docs/ex-perf.md).
import { isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { AUFSTEHEN, FAHREN, GEHEN, LERNEN } from '../../core/test-words.ts'
import { perf } from './Perf.tsx'

const html = (x: unknown) => renderToStaticMarkup(<>{x as never}</>)
const GEHT = { ...GEHEN, aux: ['sein' as const] }
const AUF = { ...AUFSTEHEN, aux: ['sein' as const] }
const FAEHRT = { ...FAHREN, aux: ['sein' as const, 'haben' as const] }
const cloze = (gap: string) => ({ de: `Wir ${gap} gegangen.`, tr: '', gap: { text: gap, nth: 0 }, word: null })

test('строка вопроса: кнопками — Partizip II виден, приставка подчёркнута; письмом — два пропуска', () => {
  expect(html(perf.view.ask(LERNEN, 'aux', null, 'word'))).toMatch(/^er <span class="gap"[^>]*> {4}<\/span> gelernt\.$/)
  expect(html(perf.view.ask(AUF, 'aux', null, 'word'))).toContain('<u>auf</u>gestanden')
  expect(html(perf.view.ask(LERNEN, 'pp', null, 'word+write')).match(/class="gap"/g)).toHaveLength(2)
  expect(html(perf.view.ask(LERNEN, 'pp', { aux: 'haben', pp: 'gelernt' }, 'word+write'))).toContain('>gelernt<')
  expect(html(perf.view.ask({ ...LERNEN, asked: ['3s'] }, 'aux', null, 'word'))).toMatch(/^es /)
  // верный второй aux — в строке он
  expect(html(perf.view.ask(FAEHRT, 'aux', { aux: 'haben', pp: null }, 'word'))).toContain('>hat<')
})

test('кнопки: hat и ist; во фразе — форма пропуска и та же форма другого', () => {
  expect(perf.view.options(LERNEN, 'aux', 'word').map((o) => o.label)).toEqual(['hat', 'ist'])
  expect(perf.view.options(GEHT, 'aux', 'phrase', undefined, cloze('sind')).map((o) => o.label)).toEqual(['haben', 'sind'])
  expect(perf.view.said(GEHT, null)).toBe('er ist gegangen')
})

test('разбор: какая часть неверна; два aux — оба верны, основной первым', () => {
  expect(perf.view.facts(GEHT, [{ aux: 'haben', pp: null }], 'aux', 'word').note?.text).toBe('У gehen — ist: er ist gegangen')
  expect(perf.view.facts(GEHT, [{ aux: 'haben', pp: 'gegangen' }], 'pp', 'word+write').note?.text).toBe('gegangen — верно; у gehen — ist')
  expect(perf.view.facts(GEHT, [{ aux: 'sein', pp: 'gegeht' }], 'pp', 'word+write').note?.text).toBe('ist — верно; Partizip II — gegangen')
  expect(perf.view.facts(FAEHRT, [{ aux: 'haben', pp: null }], 'aux', 'word').note?.text).toBe('У fahren — и ist, и hat. Основное: er ist gefahren')
  expect(perf.view.facts(LERNEN, [{ aux: 'haben', pp: null }], 'aux', 'word').note).toBeUndefined()
  const f = perf.view.facts(AUF, [{ aux: 'sein', pp: null }], 'aux', 'word')
  expect(isValidElement<{ rows: { text: string }[] }>(f.forms) && f.forms.props.rows.map((r) => r.text)).toEqual(['er steht auf', 'er ist aufgestanden'])
  expect(f.example).toBe('perf')
})

test('правила: haben — только у глагола с haben; под основным — Partizip II и ge', () => {
  const sein = perf.view.facts(GEHT, [{ aux: 'sein', pp: null }], 'aux', 'word')
  expect(sein.rule).toBeNull()
  expect(sein.more?.map((m) => m.field)).toEqual(['perf:pp', 'perf:ge'])
  const haben = perf.view.facts(LERNEN, [{ aux: 'haben', pp: 'gelernt' }], 'pp', 'word+write')
  expect(haben.rule).not.toBeNull()
  expect(haben.more?.map((m) => m.field)).toEqual(['perf:ge', 'perf:aux'])
  expect(perf.view.facts(LERNEN, [{ aux: null, pp: 'gelernt' }], 'pp', 'phrase+write').more?.map((m) => m.field)).toEqual(['perf:ge'])
})
