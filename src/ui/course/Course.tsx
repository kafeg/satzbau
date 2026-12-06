// Вкладка «Курс» (docs/course.md, «Экраны»): выбранный модуль — цель, сколько начато, три шага; ниже — все модули,
// любой можно выбрать. Выбранный модуль — настройка: тренажёр гоняет модули 1…N.
import type { Module } from '../../core/course.ts'
import type { Counts } from '../../core/lesson.ts'
import { LearnIcon, WideIcons } from '../Nav.tsx'

type Props = {
  modules: Module[]
  module: Module
  // числа элементов по модулям (открытые упражнения): начато = выучено + в работе
  counts: Map<string, Counts>
  // подпись урока «Заниматься» — та же, что в тренажёре; null — заниматься пока нечем
  lesson: string | null
  onPick: (n: number) => void
  onDialog: () => void
  onExplain: () => void
  onStart: () => void
  onDrill: () => void
  onProgress: () => void
  onSettings: () => void
  dot: boolean
}

const begun = (c?: Counts) => (c ? c.learned + c.learning : 0)
const total = (c?: Counts) => (c ? c.learned + c.learning + c.untouched : 0)

function Step({ n, title, sub, on, off }: { n: number; title: string; sub: string; on: () => void; off?: boolean }) {
  return (
    <li>
      <button className="exr" onClick={on} disabled={off}>
        <span>
          <span className="n">{n}</span>
          <span>
            <span className="t">{title}</span>
            <span className="s">{sub}</span>
          </span>
        </span>
        <span />
        <span className="chev" aria-hidden>
          ›
        </span>
      </button>
    </li>
  )
}

export function Course({
  modules,
  module: m,
  counts,
  lesson,
  onPick,
  onDialog,
  onExplain,
  onStart,
  onDrill,
  onProgress,
  onSettings,
  dot,
}: Props) {
  const c = counts.get(m.id)
  const lines = m.dialog.reduce((k, s) => k + s.lines.length, 0)
  return (
    <main className="home course themes with-bar">
      <header className="hdr">
        <h1>Курс</h1>
        <button className="ico wide" onClick={onDrill} aria-label="Тренажёр">
          <LearnIcon />
        </button>
        <WideIcons dot={dot} onProgress={onProgress} onSettings={onSettings} />
      </header>
      <div className="mod">
        <div className="no">
          Модуль {m.n} из {modules.length}
        </div>
        <div className="name">{m.title}</div>
        <div className="goal">{m.goal}</div>
        <span className="meter">
          <i style={{ width: `${(100 * begun(c)) / (total(c) || 1)}%` }} />
        </span>
        <div className="cnt">
          начато {begun(c)} из {total(c)}
        </div>
      </div>
      <ul className="exl steps">
        <Step
          n={1}
          title="Диалог"
          sub={`${m.dialog.map((s) => `«${s.title}»`).join(', ')} · ${lines} реплик`}
          on={onDialog}
        />
        <Step n={2} title="Объяснение" sub={`${m.sections.length} разделов, по странице на раздел`} on={onExplain} />
        <Step n={3} title="Занятие" sub={lesson ?? 'повторять пока нечего'} on={onStart} off={lesson === null} />
      </ul>
      <div>
        <div className="section">Модули</div>
        <ul className="list mods">
          {modules.map((x) => (
            <li key={x.id}>
              <button
                className={`theme ${x.n === m.n ? 'on' : ''}`}
                aria-current={x.n === m.n}
                onClick={() => onPick(x.n)}
              >
                <span className="name">
                  <span className="n">{x.n}</span>
                  {x.title}
                </span>
                <span className="badge">
                  {begun(counts.get(x.id))}/{total(counts.get(x.id))}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="hintline">
          Тренажёр гоняет {m.n === 1 ? 'модуль 1' : `модули 1–${m.n}`}: новое — только оттуда, повторы — всё начатое.
        </p>
      </div>
    </main>
  )
}
