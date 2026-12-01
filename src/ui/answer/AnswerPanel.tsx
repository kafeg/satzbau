// Панель ответа: зелёная или красная, в ней одна или несколько карточек слова, прокрутка внутри, «Дальше» на месте.
// Строки «Верно/Неверно» нет: вердикт — цвет нажатой кнопки и панели. ok: null — знакомство, панель без вердикта.
import type { ReactNode } from 'react'

export function AnswerPanel({ ok, fill, onNext, children }: { ok: boolean | null; fill?: boolean; onNext: () => void; children: ReactNode }) {
  return (
    <section className={`sheet ${ok === null ? 'meet' : ok ? 'ok' : 'bad'} ${fill ? 'fill' : ''}`} aria-live="polite">
      <div className="facts">{children}</div>
      <button className="go" onClick={onNext} autoFocus>
        Дальше
      </button>
    </section>
  )
}
