// Экран «Окончания прилагательных»: кнопки -e, -en, -er, -es; пропуск — окончание внутри слова, верное — у фразы.
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { answerOf } from '../../core/asked.ts'
import { adj as core } from '../../core/exercises/adj.ts'
import { cell } from '../../core/test-words.ts'
import type { Frame } from '../../core/types.ts'
import { adj } from './Adj.tsx'

// «Das ist ein tiefer See.»: пропуск — «er» в tiefer, решающее — ein tiefer See
const f: Frame = { id: 't:1', de: 'Das ist ein tiefer See.', tr: 'Это глубокое озеро.', gap: [16, 2], mark: [8, 14], words: [], buttons: null, right: 'er', why: 0 }
const mixed = cell('adj', 'ein', [], { answer: 'ending', frames: [f], why: ['{} — после ein, м. р., Nominativ: *-er* (как der)'] })
const html = (given: string | null) => renderToStaticMarkup(<>{adj.view.prompt!(mixed, 't:1', 'word', given)}</>)

test('кнопки — окончания с дефисом; верное — окончание фразы', () => {
  expect(adj.view.options(mixed, 't:1').map((o) => o.label)).toEqual(['-e', '-en', '-er', '-es'])
  expect(core.check(mixed, answerOf('t:1', 'er'), 'word')).toBe(true)
  expect(core.check(mixed, answerOf('t:1', 'e'), 'word')).toBe(false)
})

test('пропуск внутри слова — узкий, основа видна; после ответа — окончание и правило', () => {
  expect(html(null)).toContain('<span class="cell-at inner">tief<span class="cell-gap"')
  expect(html(answerOf('t:1', 'e'))).toContain('<span class="cell-fill bad">e</span>')
  const h = renderToStaticMarkup(<>{adj.view.facts(mixed, [answerOf('t:1', 'e')], 't:1', 'word').forms}</>)
  expect(h).toContain('<b>ein tiefer See</b> — после ein, м. р., Nominativ: <b>-er</b> (как der)')
})
