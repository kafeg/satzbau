// Ответ письмом (docs/app.md, «Экран ответа», AnswerInput): поле, под ним ä ö ü ß и «Проверить». После проверки как у
// кнопок: верно — поле зелёное с верным написанием; ошибка — написанное зачёркнуто «ты», под ним верное пунктиром «верно»,
// недостающие буквы подчёркнуты; верно другим словом того же значения — «тоже верно», под ним пунктиром «здесь учим».
// Об упражнении не знает: что верно — решает урок (lesson.results).
import type { RefObject } from 'react'
import { misses } from '../../core/text.ts'

const KEYS = ['ä', 'ö', 'ü', 'ß']

// done — после проверки: верно ли, верное написание для показа и also — какое слово ждали, если верно другое
// (Großmutter у карточки Oma: оба — «бабушка»)
export type Done = { ok: boolean; right: string; also?: string }
type Props = {
  text: string
  onText: (t: string) => void
  onCheck: () => void
  done: Done | null
  // поле живёт между карточками: «Дальше» ставит в него курсор в том же нажатии, иначе iPhone не откроет клавиатуру
  field: RefObject<HTMLInputElement | null>
  hint?: string
}

// верное после ошибки — зелёной пунктирной рамкой «верно», буквы, которых не хватало, подчёркнуты (и у голоса — AnswerVoice)
export function Right({ text, right, cap = 'верно' }: { text: string; right: string; cap?: string }) {
  const miss = new Set(misses(text, right))
  return (
    <div className="field right mono">
      <span className="txt">{[...right].map((ch, i) => (miss.has(i) ? <b key={i}>{ch}</b> : ch))}</span>
      <span className="cap">{cap}</span>
    </div>
  )
}

// под верным ответом другим словом — слово, которое ждали
export const Also = ({ also }: { also: string }) => <Right text={also} right={also} cap="здесь учим" />

export function AnswerInput({ text, onText, onCheck, done, field, hint = 'напиши по-немецки' }: Props) {
  const empty = text.trim() === ''
  // буква умлаута — на место курсора; кнопка не забирает фокус у поля (pointerdown), курсор встаёт за буквой
  const put = (k: string) => {
    const el = field.current
    const a = el?.selectionStart ?? text.length
    const b = el?.selectionEnd ?? text.length
    onText(text.slice(0, a) + k + text.slice(b))
    el?.focus()
    requestAnimationFrame(() => el?.setSelectionRange(a + 1, a + 1))
  }
  const cls = !done ? '' : done.ok ? 'ok' : 'bad'
  return (
    <div className="answer">
      <label className={`field ${cls}`}>
        <input
          ref={field}
          className="mono"
          value={done?.ok ? done.right : text}
          placeholder={hint}
          aria-label="Ответ"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(e) => !done && onText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || done) return
            // тот же Enter не доходит до урока: там он после проверки — «Дальше», и разбор проскочил бы
            e.preventDefault()
            e.stopPropagation()
            if (!empty) onCheck()
          }}
        />
        {done && !done.ok && <span className="cap">ты</span>}
        {done?.also && <span className="cap">тоже верно</span>}
      </label>
      {done && !done.ok && <Right text={text} right={done.right} />}
      {done?.also && <Also also={done.also} />}
      {!done && (
        <div className="tools">
          {KEYS.map((k) => (
            <button key={k} className="k" type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => put(k)}>
              {k}
            </button>
          ))}
          <button className="check" type="button" disabled={empty} onPointerDown={(e) => e.preventDefault()} onClick={onCheck}>
            Проверить
          </button>
        </div>
      )}
    </div>
  )
}
