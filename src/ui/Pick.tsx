// «Что учим»: уровень и тема на одном экране. Уровень берёт свои слова и все ниже, поэтому числа в темах
// зависят от уровня; выбор применяется сразу, тема возвращает к занятию.
import { EXERCISES } from '../core/exercises/index.ts'
import { overview } from '../core/lesson.ts'
import { pool } from '../core/pool.ts'
import type { Memory } from '../core/srs.ts'
import { plural } from '../core/text.ts'
import { LEVELS, type Level, type Theme, type Word } from '../core/types.ts'

type Props = {
  // все слова базы, как у главной: числа слов те же, что там (вместе с глаголами)
  words: Word[]
  themes: Theme[]
  level: Level
  mem: Memory
  // когда открыт экран (App: at)
  now: number
  // настройка «новых в день»: обзору она нужна, здесь из него берутся только числа слов
  perDay: number
  theme: string
  onLevel: (l: Level) => void
  onPick: (id: string) => void
  onBack: () => void
}

export function Pick({ words: all, themes, level, now, mem, perDay, theme, onLevel, onPick, onBack }: Props) {
  // слова, у которых есть хоть одно упражнение, — как на главной; повторы у «Все темы» — все, как бейдж главной,
  // у темы — только в её словах
  const words = (l: Level, t?: Theme) => {
    const mine = pool(all, l, t)
    return overview(mine, t ? mine : all, EXERCISES, mem, now, perDay)
  }
  const count = (o: ReturnType<typeof words>) => o.words.learned + o.words.learning + o.words.untouched
  const levels = LEVELS.map((l) => [l, words(l)] as const)
  const at = LEVELS.indexOf(level)
  const n = count(levels[at]![1])
  const added = at > 0 ? `слова ${LEVELS[at - 1]} и ещё ${n - count(levels[at - 1]![1])}` : `первый уровень, ${n} ${plural(n, ['слово', 'слова', 'слов'])}`

  const row = (id: string, title: string, t?: Theme) => {
    const o = words(level, t)
    const k = count(o)
    if (k === 0) return null
    return (
      <li key={id}>
        <button className={`theme ${id === theme ? 'on' : ''}`} onClick={() => onPick(id)}>
          <span className="name">
            {title} <span className="sub">· {k}</span>
          </span>
          <span className={`badge ${o.due.length ? '' : 'zero'}`}>{o.due.length || '—'}</span>
          <span className="meter" aria-hidden>
            <i style={{ width: `${(o.words.learned / k) * 100}%` }} />
            <i className="w" style={{ width: `${(o.words.learning / k) * 100}%` }} />
          </span>
        </button>
      </li>
    )
  }

  return (
    <main className="home themes">
      <header className="topbar">
        <button className="close" aria-label="Назад" onClick={onBack}>
          ‹
        </button>
        <h1>Что учим</h1>
      </header>

      <div>
        <div className="section">Уровень</div>
        <div className="lvls" role="radiogroup" aria-label="Уровень">
          {levels.map(([l, o]) => {
            const k = count(o) || 1
            return (
              <button key={l} role="radio" aria-checked={l === level} className={`lvc ${l === level ? 'on' : ''}`} onClick={() => onLevel(l)}>
                <span className="code">{l}</span>
                <span className="s">
                  {count(o)} {plural(count(o), ['слово', 'слова', 'слов'])}
                </span>
                <span className="meter" aria-hidden>
                  <i style={{ width: `${(o.words.learned / k) * 100}%` }} />
                  <i className="w" style={{ width: `${(o.words.learning / k) * 100}%` }} />
                </span>
              </button>
            )
          })}
        </div>
        <p className="hintline">
          {level} — {added} · прогресс при смене уровня сохраняется
        </p>
      </div>

      <div>
        <div className="section">
          Тема · {level} · {themes.length} {plural(themes.length, ['тема', 'темы', 'тем'])}
        </div>
        <ul className="list">
          {row('', 'Все темы')}
          {themes.map((t) => row(t.id, t.title, t))}
        </ul>
      </div>
    </main>
  )
}
