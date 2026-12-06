// Объяснение модуля: раздел — страница, «Назад» и «Дальше»; после последнего — занятие (docs/course.md, «Экраны»).
import { useEffect, useState } from 'react'
import type { Module } from '../../core/course.ts'
import type { Word } from '../../core/types.ts'
import { Section } from './Section.tsx'

type Props = {
  module: Module
  words: Map<string, Word>
  onStart: () => void
  onBack: () => void
}

export function Explain({ module, words, onStart, onBack }: Props) {
  const [i, setI] = useState(0)
  const n = module.sections.length
  // новая страница — сверху
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [i])
  const s = module.sections[i]!
  const last = i === n - 1
  return (
    <main className="home course">
      <header className="topbar">
        <button className="close" aria-label="Назад" onClick={onBack}>
          ‹
        </button>
        <h1>
          Объяснение · {i + 1} из {n}
        </h1>
      </header>
      <Section key={s.id} s={s} n={i + 1} words={words} />
      <div className="bottom pager">
        <button className="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>
          ‹ Назад
        </button>
        <button className="primary" onClick={() => (last ? onStart() : setI(i + 1))}>
          {last ? 'К занятию' : `Дальше: ${module.sections[i + 1]!.title}`}
        </button>
      </div>
    </main>
  )
}
