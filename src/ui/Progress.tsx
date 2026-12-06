// «Прогресс»: только цифры — по выбранному и по упражнениям. Перенос, версия и источники — в «Настройках».
import type { AnyExercise } from '../core/exercises/exercise.ts'
import type { Overview } from '../core/lesson.ts'
import { plural } from '../core/text.ts'

type Props = {
  // что открыто в курсе: «Модули 1–3»
  title: string
  ov: Overview
  each: [AnyExercise, Overview][]
  stored: boolean
  onBack: () => void
}

export function Progress({ title, ov, each, stored, onBack }: Props) {
  const { learned, learning, untouched } = ov.words
  const n = learned + learning + untouched
  const total = n || 1

  return (
    <main className="home with-bar">
      <header className="topbar">
        <button className="close wide" aria-label="Назад" onClick={onBack}>
          ‹
        </button>
        <h1>Прогресс</h1>
      </header>

      <div>
        <div className="section">
          {title} · {n} {plural(n, ['слово', 'слова', 'слов'])}
        </div>
        <div className="stats">
          <div className="stat">
            <b>{learned}</b>
            <span>выучено</span>
          </div>
          <div className="stat">
            <b>{learning}</b>
            <span>в работе</span>
          </div>
          <div className="stat">
            <b>{untouched}</b>
            <span>не начато</span>
          </div>
        </div>
        <div className="meter" aria-hidden>
          <i style={{ width: `${(learned / total) * 100}%` }} />
          <i className="w" style={{ width: `${(learning / total) * 100}%` }} />
        </div>
      </div>

      <div>
        <div className="section">По упражнениям</div>
        <ul className="exl">
          {each
            .filter(([, o]) => o.items.learned + o.items.learning + o.items.untouched > 0)
            .map(([ex, o]) => (
              <li key={ex.id} className="exr">
                <span>
                  <span className="t">{ex.title}</span>
                  <span className="s">
                    {o.items.learned} выучено · {o.items.learning} в работе · {o.items.untouched} не начато
                  </span>
                </span>
              </li>
            ))}
        </ul>
      </div>

      {!stored && <p className="notice">⚠ Хранилище недоступно: прогресс этой сессии не сохранится.</p>}
      <p className="sub">Сохранить прогресс в файл и перенести на другое устройство — в «Настройках».</p>
    </main>
  )
}
