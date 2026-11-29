// Главная — «Занятие»: что учим (уровень и тема одной кнопкой), смешанный урок и упражнения по отдельности. Числа
// прогресса (выучено, в работе, не начато) — только на вкладке «Прогресс».
import type { AnyExercise } from '../core/exercises/exercise.ts'
import { exercise } from '../core/exercises/index.ts'
import { type Overview, freshToday, upcoming } from '../core/lesson.ts'
import { plural } from '../core/text.ts'
import type { Level, Word } from '../core/types.ts'
import { Dot, GearIcon, ProgressIcon } from './Nav.tsx'

export const EXTRA = 10
// раздел главной по части речи упражнения (Exercise.pos)
const SECTION: Record<Word['pos'], string> = { noun: 'Существительные', verb: 'Глаголы' }

type Props = {
  level: Level
  theme: string
  // выбрана тема: она отбирает только существительные — у других разделов подпись «без темы»
  themed: boolean
  ov: Overview
  // настройка «Карточек в уроке»: по ней — состав ближайшего урока в подписи
  size: number
  // по упражнению отдельно: строки под «Заниматься»
  each: [AnyExercise, Overview][]
  onPick: () => void
  onProgress: () => void
  onSettings: () => void
  // есть новая версия — точка на шестерёнке
  dot: boolean
  onStart: (extra: number, only?: string) => void
  // встала новая версия: один раз тихая строка внизу
  updated: string | null
}

// состав урока, который начнёт кнопка: «урок: 12 повторов · 3 новых»
export function lessonOf(n: { due: number; fresh: number }): string {
  const parts = [n.due > 0 && `${n.due} ${plural(n.due, ['повтор', 'повтора', 'повторов'])}`, n.fresh > 0 && `${n.fresh} ${plural(n.fresh, ['новое', 'новых', 'новых'])}`]
  return `урок: ${parts.filter(Boolean).join(' · ')}`
}

// итог дня — строками под составом урока: повторов больше, чем входит в урок, — сколько уроков они займут
export function dayOf(due: number, inLesson: number, fresh: number): string[] {
  const n = Math.ceil(due / Math.max(1, inLesson))
  return [due > inLesson ? `повторы ≈ ${n} ${plural(n, ['урок', 'урока', 'уроков'])}` : `к повтору ${due}`, `новых сегодня ещё ${fresh}`]
}

export function Brand() {
  return (
    <span className="brand">
      <span className="art g-m">der</span> Satzbau
    </span>
  )
}

export function Home({ level, theme, themed, ov, size, each, onPick, onProgress, onSettings, dot, onStart, updated }: Props) {
  const due = ov.due.length
  const fresh = freshToday(ov)
  const more = Math.min(EXTRA, ov.fresh.length)
  const next = upcoming(ov, size, 0)

  return (
    <main className="home with-bar">
      <header className="hdr">
        <h1>
          <Brand />
        </h1>
        <button className="flt" onClick={onPick} aria-label={`Что учим: ${level}, ${theme}`}>
          <span className="lv">{level}</span>
          <span className="t">{theme}</span>
        </button>
        <button className="ico wide" onClick={onProgress} aria-label="Прогресс">
          <ProgressIcon />
        </button>
        <button className="ico wide" onClick={onSettings} aria-label="Настройки">
          <GearIcon />
          <Dot on={dot} />
        </button>
      </header>

      {due + fresh > 0 ? (
        <button className="cta" onClick={() => onStart(0)}>
          <span>
            <span className="cta-title">Заниматься</span>
            <span className="cta-sub">{lessonOf(next)}</span>
            {dayOf(due, next.due, fresh).map((t) => (
              <span key={t} className="cta-day">
                {t}
              </span>
            ))}
          </span>
          {due > 0 && <span className="badge">{due}</span>}
        </button>
      ) : more > 0 ? (
        <button className="cta" onClick={() => onStart(more)}>
          <span>
            <span className="cta-title">На сегодня всё</span>
            <span className="cta-sub">повторы пройдены, новые на сегодня тоже · взять ещё {more} новых</span>
          </span>
        </button>
      ) : (
        <div className="card">
          <span>
            <span className="cta-title">Повторять пока нечего</span>
            <span className="cta-sub">все слова начаты, следующий повтор — по расписанию</span>
          </span>
        </div>
      )}

      {[...new Set(each.map(([ex]) => ex.pos))].map((pos) => (
      <div key={pos}>
        <div className="section">
          {SECTION[pos]}
          {themed && pos !== 'noun' && <span className="sub"> · без темы</span>}
        </div>
        <ul className="exl">
          {each.filter(([ex]) => ex.pos === pos).map(([ex, o]) => {
            const d = o.due.length
            const f = freshToday(o)
            // на сегодня всё, но новые есть — та же «ещё N новых», что у большой кнопки, только для этого упражнения
            const extra = d + f === 0 ? Math.min(EXTRA, o.fresh.length) : 0
            const empty = d + f + extra === 0
            const sub =
              d + f > 0
                ? lessonOf(upcoming(o, size, 0))
                : extra > 0
                  ? `на сегодня всё · взять ещё ${extra} новых`
                  : ex.after && o.words.untouched > 0
                    ? `новые открываются после «${exercise(ex.after)?.title}»`
                    : 'повторять пока нечего'
            return (
              <li key={ex.id}>
                <button className="exr" disabled={empty} onClick={() => onStart(extra, ex.id)}>
                  <span>
                    <span className="t">{ex.title}</span>
                    <span className="s">{sub}</span>
                  </span>
                  {d > 0 ? <span className="badge on">{d}</span> : <span />}
                  <span className="chev" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      ))}

      {updated && <p className="updated">Обновлено до {updated}</p>}
    </main>
  )
}
