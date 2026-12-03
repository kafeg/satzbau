// Фраза с пропуском (подача «во фразе»): слово подчёркнуто; после ответа в пропуске ответ цветом.
// Если пропуск — само слово (множественное), какое слово — под фразой после перевода (cue).
import { around } from '../../core/text.ts'
import type { Cloze } from '../../core/types.ts'
import { Art, type Tone } from './Art.tsx'

// who — строка над фразой (кому: du, ihr), если по фразе вопрос не виден
export function PhrasePrompt({ cloze, fill, cue, who }: { cloze: Cloze; fill: Tone | null; cue: string | null; who?: string | null }) {
  const [a, gap, rest] = around(cloze.de, cloze.gap.text, cloze.gap.nth)
  // слово ищем после пропуска: его номер среди одинаковых токенов считался от начала фразы
  let before = 0
  while (cloze.word && around(a, cloze.word.text, before)[1]) before++
  const [b, w, c] = cloze.word ? around(rest, cloze.word.text, cloze.word.nth - before) : [rest, '', '']
  return (
    <>
      <div className="art-line">{who && <span className="who mono">{who}</span>}</div>
      <div className="phrase">
        {a}
        {/* до ответа в пропуске нет ответа даже в разметке: его прочли бы экранный диктор и копирование */}
        {fill ? <Art g={fill} text={gap} /> : <span className="gap" aria-label="пропуск">{' '.repeat(4)}</span>}
        {b}
        {w && <u>{w}</u>}
        {c}
      </div>
      <div className="ru small">
        {cloze.tr}
        {cue && (
          <>
            {' · '}
            <b>{cue}</b>
          </>
        )}
      </div>
    </>
  )
}
