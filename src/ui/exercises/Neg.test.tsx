// Экран «nicht или kein»: до ответа фраза не выдаёт ответ (ни формы, ни перевода), после — форма, правило и перевод.
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { answerOf } from '../../core/asked.ts'
import { cell } from '../../core/test-words.ts'
import type { Frame } from '../../core/types.ts'
import { neg } from './Neg.tsx'

const f: Frame = { id: 't:1', de: 'Hast du keinen Fernseher?', tr: 'У тебя нет телевизора?', gap: [8, 6], mark: [15, 9], words: [], buttons: null, right: null, why: 0 }
const kein = cell('neg', 'kein', [], { frames: [f], why: ['{} — без артикля: *kein*'] })
const html = (given: string | null) => renderToStaticMarkup(<>{neg.view.prompt!(kein, 't:1', 'word', given)}</>)

test('до ответа — пропуск без формы и без перевода', () => {
  const h = html(null)
  expect(h).toContain('Hast du ')
  expect(h).toContain('Fernseher?')
  expect(h).not.toMatch(/kein|телевизор/)
})

test('после ответа: верно — форма из фразы, ошибка — нажатое; решающее подчёркнуто', () => {
  expect(html(answerOf('t:1', 'kein'))).toContain('<span class="cell-fill ">keinen</span>')
  expect(html(answerOf('t:1', 'nicht'))).toContain('<span class="cell-fill bad">nicht</span>')
  expect(html(answerOf('t:1', 'nicht'))).toContain('<u>Fernseher</u>')
})

test('разбор: правило со словом фразы, форма kein, перевод', () => {
  const h = renderToStaticMarkup(<>{neg.view.facts(kein, [answerOf('t:1', 'nicht')], 't:1', 'word').forms}</>)
  expect(h).toContain('<b>Fernseher</b> — без артикля: <b>kein</b>')
  expect(h).toContain('форма — как у ein: <b>keinen</b>')
  expect(h).toContain('Hast du keinen Fernseher? — У тебя нет телевизора?')
  expect(neg.view.said(kein, answerOf('t:1', 'kein'), 't:1')).toBe('Hast du keinen Fernseher?')
})
