// Теория части модуля и «Почитать» (docs/course.md, «Шаги модуля»): раздел — страница, «Назад» и «Дальше»; после
// последней — занятие части, если у неё есть элементы.
import { useEffect, useState } from 'react'
import type { Part } from '../../core/course.ts'
import type { Word } from '../../core/types.ts'
import { Section } from './Section.tsx'

type Props = {
  part: Part
  // заголовок («Часть 2», «Почитать») и номер первого раздела в модуле: страницы нумеруются по модулю
  title: string
  first: number
  words: Map<string, Word>
  onStart: () => void
  onBack: () => void
}

export function Explain({ part, title, first, words, onStart, onBack }: Props) {
  const [i, setI] = useState(0)
  const ss = part.sections
  // новая страница — сверху
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [i])
  const s = ss[i]!
  const last = i === ss.length - 1
  return (
    <main className="home course">
      <header className="topbar">
        <button className="close" aria-label="Назад" onClick={onBack}>
          ‹
        </button>
        <h1>
          {title} · {i + 1} из {ss.length}
        </h1>
      </header>
      <Section key={s.id} s={s} n={first + i + 1} words={words} />
      <div className="bottom pager">
        <button className="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>
          ‹ Назад
        </button>
        <button className="primary" onClick={() => (last ? onStart() : setI(i + 1))}>
          {last ? (part.items.length > 0 ? `Занятие: ${part.items.length}` : 'Готово') : `Дальше: ${ss[i + 1]!.title}`}
        </button>
      </div>
    </main>
  )
}
