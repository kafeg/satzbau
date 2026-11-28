// Формы существительного строкой: артикль и слово · die и множественное (или «kein Pl.») · также …
// Одна разметка для разбора и итога у рода и множественного. Артикль со словом не разрываются; в разборе
// шрифт мельче по длине слова (--len, стили .forms .nf), как слово в карточке задания.
import type { CSSProperties, ReactNode } from 'react'
import { NO_PLURAL } from '../../core/exercises/plural.ts'
import type { Noun } from '../../core/types.ts'
import { Art } from './Art.tsx'

// pl — как нарисовать форму множественного (с выделенными буквами), без него — первая форма текстом
export function NounForms({ word, pl, also }: { word: Noun; pl?: ReactNode; also?: string }) {
  const len = Math.max(...[word.lemma, word.plural[0] ?? ''].map((x) => [...x].length)) + 4
  return (
    <span className="nf" style={{ '--len': len } as CSSProperties}>
      <span className="pair">
        <Art g={word.gender[0]!} /> <span className="mono">{word.lemma}</span>
      </span>
      {word.plural[0] ? (
        <>
          {' · '}
          <span className="pair">
            <Art g="pl" /> {pl ?? <span className="mono">{word.plural[0]}</span>}
          </span>
        </>
      ) : (
        // plural: [] — словарь подтвердил: множественного нет (docs/data-model.md, «Только ед. ч.»)
        <span className="also"> · {NO_PLURAL}</span>
      )}
      {also && <span className="also"> · также {also}</span>}
    </span>
  )
}
