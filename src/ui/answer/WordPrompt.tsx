// Карточка задания (docs/app.md, «Экран ответа»): строка артикля над словом занята всегда — слово не сдвигается.
// Длинное слово не рвётся посередине: шрифт мельче по длине (fit).
import type { ReactNode } from 'react'
import { Art, type Tone } from './Art.tsx'
import { fit } from './fit.ts'

// lemma — слово, как его учат (View.title: у возвратного глагола «sich freuen»); strong — строка вопроса и есть вопрос
// показа (лицо у спряжения: «du …?»), она крупно; без него — подсказка о слове («die …?»); ipa — транскрипция под словом
type Props = {
  lemma: string
  ru: string | null
  art: Tone | null
  ask: ReactNode
  strong?: boolean
  ipa?: string | null
}

export function WordPrompt({ lemma, ru, art, ask, strong, ipa }: Props) {
  return (
    <>
      <div className="art-line">{art && <Art g={art} />}</div>
      <div className="lemma mono fit" style={fit([lemma])}>
        {lemma}
      </div>
      {ipa && <div className="word-ipa">{ipa}</div>}
      <div className="ru">{ru}</div>
      {ask && <div className={`ask mono ${strong ? 'strong' : ''}`}>{ask}</div>}
    </>
  )
}
