// Ответ письмом (docs/app.md, «Экран ответа», AnswerInput): поле, под ним ä ö ü ß и «Проверить». После проверки как у
// кнопок: верно — поле зелёное с верным написанием; ошибка — написанное зачёркнуто «ты», под ним верное пунктиром «верно»,
// недостающие буквы подчёркнуты. Об упражнении не знает: что верно — решает урок (lesson.results).
import type { RefObject } from 'react'
import { misses } from '../../core/text.ts'

const KEYS = ['ä', 'ö', 'ü', 'ß']

// done — после проверки: верно ли и верное написание для показа
type Props = {
  text: string
  onText: (t: string) => void
  onCheck: () => void
  done: { ok: boolean; right: string } | null
  // поле живёт между карточками: «Дальше» ставит в него курсор в том же нажатии, иначе iPhone не откроет клавиатуру
  field: RefObject<HTMLInputElement | null>
}

// верное после ошибки — зелёной пунктирной рамкой «верно», буквы, которых не хватало, подчёркнуты (и у голоса — AnswerVoice)
export function Right({ text, right }: { text: string; right: string }) {
  const miss = new Set(misses(text, right))
  return (
    <div className="field right mono">
      <span className="txt">{[...right].map((ch, i) => (miss.has(i) ? <b key={i}>{ch}</b> : ch))}</span>
      <span className="cap">верно</span>
    </div>
  )
}

export function AnswerInput({ text, onText, onCheck, done, field }: Props) {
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
          placeholder="напиши по-немецки"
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
      </label>
      {done && !done.ok && <Right text={text} right={done.right} />}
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
