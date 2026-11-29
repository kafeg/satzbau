// Фраза-пример с выделенным словом и переводом; токен слова — с нужными признаками (docs/app.md, «Экран ответа»):
// число у существительного, лицо в Präsens у глагола; у отделяемого выделена и приставка в конце.
import { useMemo } from 'react'
import { around } from '../../core/text.ts'
import type { Data } from '../../store/db.ts'

type Props = { data: Data; wordId: string; field: string; mark: string }

export function Example({ data, wordId, field, mark }: Props) {
  const ex = useMemo(() => data.example(wordId, field), [data, wordId, field])
  if (!ex) return null
  const [a, w, c] = around(ex.de, ex.word, ex.nth)
  // приставка ищется после слова: её номер считался от начала фразы
  let before = 0
  while (ex.also && around(a + w, ex.also.text, before)[1]) before++
  const [b, p, d] = ex.also ? around(c, ex.also.text, ex.also.nth - before) : [c, '', '']
  return (
    <div className="example">
      <p className="de">
        {a}
        <mark className={mark}>{w}</mark>
        {b}
        {p && <mark className={mark}>{p}</mark>}
        {d}
      </p>
      <p className="tr">{ex.tr}</p>
    </div>
  )
}
