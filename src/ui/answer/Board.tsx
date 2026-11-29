// Раскладка (docs/app.md, «Подача»): несколько вопросов строками в карточке, ответы — те же кнопки (Choices) снизу.
// Выделенная строка получает нажатый ответ, выделение идёт к следующей пустой; заполнена последняя — шаг отвечен.
// Кнопки активны до конца (погасшая выдала бы ответ). После ответа они остаются, только если несут ответ (keep —
// признак подачи, решает Lesson); иначе их место занимает панель разбора. Ничего не знает об упражнении: строки,
// место ответа, варианты и проверка — от того, кто её ставит.
import { type ReactNode, useState } from 'react'
import { Choices, type Option } from './Choices.tsx'
import { fit } from './fit.ts'
import { Say } from './Say.tsx'

// before — ответ в колонке перед строкой (артикль перед словом); after — строка в колонке, ответ после (форма после лица)
export type Place = 'before' | 'after'

// длинный ответ при ошибке — в два этажа: твой зачёркнут сверху, верный под ним
const TWO = 12

// куда идёт выделение после ответа в строку cur: к следующей пустой по кругу; пустых нет — null, раскладка отвечена
export function nextRow(picks: (number | null)[], cur: number): number | null {
  const n = picks.length
  for (let k = 1; k <= n; k++) if (picks[(cur + k) % n] === null) return (cur + k) % n
  return null
}

// ошибка в два этажа: только у ответа после строки (форма после лица) и если твой или верный длиннее TWO знаков
export function twoFloors(place: Place, mine: string, good: string): boolean {
  return place === 'after' && Math.max([...mine].length, [...good].length) > TWO
}

// что стоит в свободной колонке и решает размер шрифта строк (fit): слова у before, ответы у after
export function freeTexts(place: Place, rows: string[], labels: string[]): string[] {
  return place === 'before' ? rows : labels
}

type Props = {
  tag: ReactNode
  head: ReactNode
  rows: string[]
  // мелкая строка под подписью строки (перевод), null — нет
  subs: (string | null)[]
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

export function Board({ tag, head, rows, subs, place, options, right, done, keep, said, onAnswer }: Props) {
  const [picks, setPicks] = useState<(number | null)[]>(() => rows.map(() => null))
  const [sel, setSel] = useState(0)
  const cur = done ? -1 : sel

  // ответ — в выделенную строку (можно выбрать и заполненную — переответить), выделение — к следующей пустой
  const put = (i: number) => {
    if (cur < 0) return
    const next = picks.map((p, k) => (k === cur ? i : p))
    setPicks(next)
    const to = nextRow(next, cur)
    if (to === null) onAnswer(next as number[])
    else setSel(to)
  }

  const answer = (i: number) => <span className={options[i]!.tone ?? 'x'}>{options[i]!.label}</span>
  const gap = <span className="gap" />
  const labels = options.map((o) => o.label)
  let two = false

  const row = (label: string, k: number) => {
    const p = picks[k]!
    const good = options.findIndex((_, i) => right(k, i))
    const bad = done && p !== null && !right(k, p)
    const cls = k === cur ? 'cur' : p === null ? 'empty' : bad ? 'bad' : done ? 'ok' : 'got'
    const sub = subs[k] ? <small className="bsub">{subs[k]}</small> : null
    let col: ReactNode = label
    let rest: ReactNode = p === null ? gap : answer(p)
    const wide = bad && twoFloors(place, labels[p]!, labels[good]!)
    two ||= wide
    if (place === 'before') {
      // артикль: верный в колонке, твой зачёркнут левее
      col = p === null ? gap : bad ? <><s className="strike">{options[p]!.label}</s>{answer(good)}</> : answer(p)
      rest = <span className="bw">{label}{sub}</span>
    } else if (bad) {
      // форма: твой в колонке, верный правее; длинная — под ним
      rest = <><s className="strike">{options[p]!.label}</s><span className="fix">{options[good]!.label}</span></>
    }
    return (
      <button
        key={k}
        className={`brow ${cls} ${wide ? 'two' : ''}`}
        aria-current={k === cur || undefined}
        disabled={done}
        onClick={(e) => (setSel(k), e.currentTarget.blur())}
      >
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
        <div className={`brows fit ${place} ${two ? 'roomy' : ''}`} style={fit(freeTexts(place, rows, labels))}>
          {list}
        </div>
        {done && <Say text={said} />}
      </section>
      {(!done || keep) && <Choices options={options} chosen={done ? -1 : null} right={null} onPick={put} />}
    </>
  )
}
