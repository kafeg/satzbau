// Раскладка (docs/app.md, «Подача»): несколько вопросов строками в карточке, ответы — те же кнопки (Choices) снизу.
// Выделенная строка получает нажатый ответ, выделение идёт к следующей пустой; заполнена последняя — шаг отвечен.
// Кнопки активны до конца (погасшая выдала бы ответ). После ответа они остаются, только если несут ответ (keep —
// признак подачи, решает Lesson); иначе их место занимает панель разбора. Ничего не знает об упражнении: строки, место ответа, варианты и проверка — от того, кто её ставит.
import { type ReactNode, useState } from 'react'
import { Choices, type Option } from './Choices.tsx'
import { Say } from './Say.tsx'

// before — ответ в колонке перед строкой (артикль перед словом); after — строка в колонке, ответ после (форма после лица)
export type Place = 'before' | 'after'

// длинный ответ при ошибке — в два этажа: твой зачёркнут сверху, верный под ним
const TWO = 12
// строки длиннее — мельче, чтобы самое длинное слово A1–A2 (23 знака) влезло рядом с колонкой
const SMALL = 18

type Props = {
  tag: ReactNode
  head: ReactNode
  rows: string[]
  place: Place
  options: Option[]
  // верен ли вариант i для строки k
  right: (k: number, i: number) => boolean
  done: boolean
  // кнопки после ответа несут ответ — остаются; нет — уходят
  keep: boolean
  // «послушать» после ответа — вся карточка
  said: string
  onAnswer: (picks: number[]) => void
}

export function Board({ tag, head, rows, place, options, right, done, keep, said, onAnswer }: Props) {
  const [picks, setPicks] = useState<(number | null)[]>(() => rows.map(() => null))
  const [sel, setSel] = useState(0)
  const cur = done ? -1 : sel

  // ответ — в выделенную строку (можно выбрать и заполненную — переответить), выделение — к следующей пустой
  const put = (i: number) => {
    if (cur < 0) return
    const next = picks.map((p, k) => (k === cur ? i : p))
    setPicks(next)
    const empty = next.map((_, k) => (cur + 1 + k) % next.length).find((k) => next[k] === null)
    if (empty === undefined) onAnswer(next as number[])
    else setSel(empty)
  }

  const answer = (i: number) => <span className={options[i]!.tone ?? 'x'}>{options[i]!.label}</span>
  const gap = <span className="gap" />
  const free = place === 'before' ? rows : options.map((o) => o.label)
  const small = Math.max(...free.map((x) => [...x].length)) > SMALL
  let two = false

  const row = (label: string, k: number) => {
    const p = picks[k]!
    const good = options.findIndex((_, i) => right(k, i))
    const bad = done && p !== null && !right(k, p)
    const cls = k === cur ? 'cur' : p === null ? 'empty' : bad ? 'bad' : done ? 'ok' : 'got'
    let col: ReactNode = label
    let rest: ReactNode = p === null ? gap : answer(p)
    const wide = bad && place === 'after' && Math.max([...options[p]!.label].length, [...options[good]!.label].length) > TWO
    two ||= wide
    if (place === 'before') {
      // артикль: верный в колонке, твой зачёркнут левее
      col = p === null ? gap : bad ? <><s className="strike">{options[p]!.label}</s>{answer(good)}</> : answer(p)
      rest = label
    } else if (bad) {
      // форма: твой в колонке, верный правее; длинная — под ним
      rest = <><s className="strike">{options[p]!.label}</s><span className="fix">{options[good]!.label}</span></>
    }
    return (
      <button key={k} className={`brow ${cls} ${wide ? 'two' : ''}`} disabled={done} onClick={(e) => (setSel(k), e.currentTarget.blur())}>
        <span className="p">{col}</span>
        <span className="v">{rest}</span>
      </button>
    )
  }
  const list = rows.map(row)

  return (
    <>
      <section className="word">
        {tag}
        {head}
        <div className={`brows ${place} ${small ? 'small' : ''} ${two ? 'roomy' : ''}`}>{list}</div>
        {done && <Say text={said} />}
      </section>
      {(!done || keep) && <Choices options={options} chosen={done ? -1 : null} right={null} onPick={put} />}
    </>
  )
}
