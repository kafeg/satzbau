// Формы существительного строкой: артикль и слово · die и множественное (или «kein Pl.») · также …
// Одна разметка для разбора и итога у рода и множественного. Артикль со словом не разрываются; шрифт мельче по
// длине (fit), как слово в карточке задания.
import type { ReactNode } from 'react'
import { ARTICLE, type Noun } from '../../core/types.ts'
import { NO_PLURAL } from '../../core/text.ts'
import { Art } from './Art.tsx'
import { fit } from './fit.ts'

// артикль и слово: «der Tisch» — и в строке форм, и отдельно (итог урока рода)
export function NounSg({ word }: { word: Noun }) {
  return (
    <span className="pair">
      <Art g={word.gender[0]!} /> <span className="mono">{word.lemma}</span>
    </span>
  )
}

// pl — как нарисовать форму множественного (с выделенными буквами), без него — первая форма текстом
export function NounForms({ word, pl, also }: { word: Noun; pl?: ReactNode; also?: string }) {
  const g = ARTICLE[word.gender[0]!]
  return (
    <span className="nf fit" style={fit([`${g} ${word.lemma}`, word.plural[0] ? `die ${word.plural[0]}` : ''])}>
      <NounSg word={word} />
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
