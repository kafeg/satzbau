// Данные экрана Imperativ: заметка, выделенная строка таблицы, строка вопроса, кому над фразой (docs/ex-imp.md).
import { isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { AUFSTEHEN, FAHREN, GEBEN, SEIN } from '../../core/test-words.ts'
import { imp } from './Imp.tsx'

const html = (x: unknown) => renderToStaticMarkup(<>{x as never}</>)

test('ошибка: Präsens du, чужое лицо, ничья форма', () => {
  expect(imp.view.facts(FAHREN, [{ p: 'du', f: 'fährst' }], 'du', 'word').note?.text).toBe('fährst — это Präsens: du fährst. Imperativ у du: fahr')
  expect(imp.view.facts(GEBEN, [{ p: 'Sie', f: 'gebt' }], 'Sie', 'word').note?.text).toBe('gebt — это ihr. У Sie: geben Sie')
  expect(imp.view.facts(AUFSTEHEN, [{ p: 'ihr', f: 'steh' }], 'ihr', 'word').note?.text).toBe('steh auf — это du. У ihr: steht auf')
  expect(imp.view.facts(FAHREN, [{ p: 'du', f: 'fähr' }], 'du', 'word').note?.text).toBe('У du: fahr')
})

test('без ошибки: e → i остаётся; таблица — три лица, выделено спрошенное; пример по лицу', () => {
  const f = imp.view.facts(GEBEN, [{ p: 'du', f: 'gib' }], 'du', 'word')
  expect(f.note?.text).toBe('e → i остаётся, как в du gibst: gib!')
  expect(f.example).toBe('imp:du')
  expect(isValidElement<{ hit: number[]; rows: { text: string }[] }>(f.forms) && f.forms.props.rows.map((r) => r.text)).toEqual(['gib!', 'gebt!', 'geben Sie!'])
  expect(isValidElement<{ hit: number[] }>(f.forms) && f.forms.props.hit).toEqual([0])
  expect(imp.view.facts(FAHREN, [{ p: 'du', f: 'fahr' }], 'du', 'word').note).toBeUndefined()
  expect(imp.view.facts(SEIN, [{ p: 'du', f: 'sei' }], 'du', 'word').note).toBeUndefined()
})

test('строка вопроса: пропуск и что вокруг; после ответа — верный глагол', () => {
  expect(html(imp.view.ask(AUFSTEHEN, 'du'))).toContain('du: <span class="gap"')
  expect(html(imp.view.ask(AUFSTEHEN, 'Sie'))).toMatch(/<span> Sie<\/span><span> <u>auf<\/u><\/span>!$/)
  expect(html(imp.view.ask(FAHREN, 'du', { p: 'du', f: 'fahre' }))).toContain('>fahre<')
  expect(html(imp.view.ask(FAHREN, 'du', { p: 'du', f: 'fährst' }))).toContain('>fahr<')
})

test('над фразой — кому, у Sie — нет; варианты одни на все лица', () => {
  expect(imp.view.phrase!.who!(FAHREN, 'ihr')).toBe('ihr')
  expect(imp.view.phrase!.who!(FAHREN, 'Sie')).toBeNull()
  expect(imp.view.options(FAHREN, 'Sie').map((o) => o.label)).toEqual(['fahr', 'fahrt', 'fahren', 'fährst'])
  expect(imp.view.said(AUFSTEHEN, { p: 'Sie', f: 'stehen' })).toBe('stehen Sie auf!')
})
