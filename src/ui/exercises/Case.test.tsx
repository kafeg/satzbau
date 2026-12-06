// Экран «Nominativ или Akkusativ»: кнопки — пара форм фразы, слева Nominativ; до ответа пропуск пуст.
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { answerOf } from '../../core/asked.ts'
import { cell } from '../../core/test-words.ts'
import type { Frame } from '../../core/types.ts'
import { cases } from './Case.tsx'

const f: Frame = { id: 't:1', de: 'Fangt nicht ohne mich an!', tr: 'Не начинайте без меня!', gap: [17, 4], mark: [12, 9], words: [], buttons: ['ich', 'mich'], right: null, why: 0 }
const acc = cell('case', 'acc', [], { answer: 'acc', frames: [f], why: ['{} — после этого предлога всегда *Akkusativ*'] })
const html = (given: string | null) => renderToStaticMarkup(<>{cases.view.prompt!(acc, 't:1', 'word', given)}</>)

test('кнопки — ich и mich; до ответа пропуск пуст, после — форма и решающее вокруг пропуска', () => {
  expect(cases.view.options(acc, 't:1').map((o) => o.label)).toEqual(['ich', 'mich'])
  expect(html(null)).not.toContain('mich')
  expect(html(answerOf('t:1', 'mich'))).toContain('<u>ohne</u> <span class="cell-at "><span class="cell-fill ">mich</span></span>')
  expect(html(answerOf('t:1', 'ich'))).toContain('<span class="cell-fill bad">ich</span>')
  const h = renderToStaticMarkup(<>{cases.view.facts(acc, [answerOf('t:1', 'ich')], 't:1', 'word').forms}</>)
  expect(h).toContain('<b>ohne mich</b> — после этого предлога всегда <b>Akkusativ</b>')
  expect(h).not.toContain('форма — как у ein')
})
