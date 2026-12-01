import { createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { AnswerInput } from './AnswerInput.tsx'

const show = (done: Parameters<typeof AnswerInput>[0]['done'], text = 'Großmutter') =>
  renderToStaticMarkup(<AnswerInput text={text} onText={() => {}} onCheck={() => {}} done={done} field={createRef()} />)

test('верно другим словом того же значения: «тоже верно», под ним пунктиром слово, которое ждали', () => {
  const html = show({ ok: true, right: 'Großmutter', also: 'Oma' })
  expect(html).toContain('class="field ok"')
  expect(html).toContain('тоже верно')
  expect(html).toMatch(/class="field right mono"><span class="txt">Oma<\/span><span class="cap">здесь учим<\/span>/)
  // обычный верный ответ — без второй строки
  expect(show({ ok: true, right: 'Oma' }, 'Oma')).not.toContain('здесь учим')
})
