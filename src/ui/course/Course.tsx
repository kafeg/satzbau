// Вкладка «Курс» (docs/course.md, «Шаги модуля»): выбранный модуль — цель, сколько начато, пять частей: подготовка,
// теория (части «страницы → занятие»), домашка, тесты, дополнительно (диалог, «Почитать»); ниже — все модули, любой можно выбрать. Выбранный модуль — настройка: тренажёр гоняет модули 1…N.
import type { ReactNode } from 'react'
import type { Module } from '../../core/course.ts'
import type { Counts } from '../../core/lesson.ts'
import { plural } from '../../core/text.ts'
import { LearnIcon, WideIcons } from '../Nav.tsx'

type Props = {
  modules: Module[]
  module: Module
  // числа элементов по модулям (открытые упражнения): начато = выучено + в работе
  counts: Map<string, Counts>
  // части модуля: название, подпись (страницы, элементы занятия, сколько начато), всё начато
  parts: { title: string; sub: string; done: boolean }[]
  // подпись подготовки: сколько слов и фраз, букв
  prep: string
  // заголовки разделов «Почитать»
  read: string[]
  // тесты модуля: название, подача, вопросов, счёт последнего прохода [верно с первого раза, вопросов]
  tests: { title: string; sub: string; n: number; score?: [number, number] }[]
  onPick: (n: number) => void
  onPrep: () => void
  onDialog: () => void
  onRead: () => void
  onPart: (i: number) => void
  onPractice: () => void
  onTest: (i: number) => void
  onDrill: () => void
  onProgress: () => void
  onSettings: () => void
  dot: boolean
}

// часть модуля: заголовок с номером, шаги списком
function Part({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div>
      <div className="section">
        {n} · {title}
      </div>
      <ul className="exl steps">{children}</ul>
    </div>
  )
}

const begun = (c?: Counts) => (c ? c.learned + c.learning : 0)
const total = (c?: Counts) => (c ? c.learned + c.learning + c.untouched : 0)

// строка шага; n — номер части теории: кружок, у начатой целиком — закрашен
function Step({
  n,
  title,
  sub,
  on,
  off,
  done,
}: {
  n?: number
  title: string
  sub: string
  on: () => void
  off?: boolean
  done?: boolean
}) {
  return (
    <li className={done ? 'done' : ''}>
      <button className="exr" onClick={on} disabled={off}>
        <span>
          {n !== undefined && <span className="n">{n}</span>}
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
  parts,
  prep,
  read,
  tests,
  onPick,
  onPrep,
  onDialog,
  onRead,
  onPart,
  onPractice,
  onTest,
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
      <Part n={1} title="Подготовка">
        <Step title="Слова, фразы, алфавит" sub={prep} on={onPrep} />
      </Part>
      <Part n={2} title="Теория">
        {parts.map((p, i) => (
          <Step key={i} n={i + 1} title={p.title} sub={p.sub} done={p.done} on={() => onPart(i)} />
        ))}
      </Part>
      <Part n={3} title="Домашка">
        <Step
          title="Всё вперемешку"
          sub={`${total(c)} ${plural(total(c), ['элемент', 'элемента', 'элементов'])} модуля, разными подачами`}
          on={onPractice}
          off={begun(c) === 0}
        />
      </Part>
      {tests.length > 0 && (
        <Part n={4} title="Тесты">
          {tests.map((t, i) => (
            <Step
              key={t.title}
              title={t.title}
              sub={`${t.sub}: ${t.n} ${plural(t.n, ['вопрос', 'вопроса', 'вопросов'])} по разу${t.score ? ` · последний: ${t.score[0]} из ${t.score[1]}` : ''}`}
              on={() => onTest(i)}
              off={begun(c) === 0}
            />
          ))}
        </Part>
      )}
      <Part n={5} title="Дополнительно">
        {m.dialog.length > 0 && (
          <Step
            title="Диалог"
            sub={`${m.dialog.map((s) => `«${s.title}»`).join(', ')} · ${lines} реплик`}
            on={onDialog}
          />
        )}
        {read.length > 0 && <Step title="Почитать" sub={read.join(' · ')} on={onRead} />}
      </Part>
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
