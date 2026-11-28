// Карточка задания (docs/app.md, «Экран ответа»): строка артикля над словом занята всегда — слово не сдвигается.
// Длинное слово не рвётся посередине: шрифт мельче по длине (fit).
import { lemmaOf } from '../../core/text.ts'
import type { Word } from '../../core/types.ts'
import { Art, type Tone } from './Art.tsx'
import { fit } from './fit.ts'

// слово — как его учат: у возвратного глагола с sich (lemmaOf); strong — строка вопроса и есть вопрос показа
// (лицо у спряжения: «du …?»), она крупно; без него — подсказка о слове («die …?»)
export function WordPrompt({ word, art, ask, strong }: { word: Word; art: Tone | null; ask: string | null; strong?: boolean }) {
  const lemma = lemmaOf(word)
  return (
    <>
      <div className="art-line">{art && <Art g={art} />}</div>
      <div className="lemma mono fit" style={fit([lemma])}>
        {lemma}
      </div>
      <div className="ru">{word.ru}</div>
      {ask && <div className={`ask mono ${strong ? 'strong' : ''}`}>{ask}</div>}
    </>
  )
}
