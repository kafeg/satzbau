// Таблица форм в разборе (docs/app.md, «Экран ответа»): подпись и форма строками; столбцы — то же правило длины, что
// у кнопок: формы до 8 знаков — по два столбца (у Präsens: ед. ч. | мн. ч.), длиннее — один. Спрошенные строки выделены.
import type { ReactNode } from 'react'

export type FormRow = { label: string; text: string; show?: ReactNode }

// строки по рядам таблицы: два столбца — первая половина слева, вторая справа (ich | wir, du | ihr, er | sie)
export function grid(texts: string[]): number[][] {
  const half = Math.ceil(texts.length / 2)
  const wide = texts.length > 1 && Math.max(...texts.map((t) => [...t].length)) <= 8
  return wide ? Array.from({ length: half }, (_, i) => [i, i + half].filter((k) => k < texts.length)) : texts.map((_, i) => [i])
}

// выделенные строки разбора: спрошенные — неверные, а у одного вопроса и верный; rows — вопросы строк по порядку
export function hits<A extends { p: string }>(got: A[], ok: (a: A) => boolean, rows: string[]): number[] {
  return got.filter((a) => got.length === 1 || !ok(a)).map((a) => rows.indexOf(a.p))
}

export function FormsTable({ rows, hit }: { rows: FormRow[]; hit: number[] }) {
  return (
    <table className="ftab">
      <tbody>
        {grid(rows.map((r) => r.text)).map((ks) => (
          <tr key={ks[0]}>
            {ks.map((k) => (
              <Cell key={k} row={rows[k]!} on={hit.includes(k)} />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Cell({ row, on }: { row: FormRow; on: boolean }) {
  return (
    <>
      <td className={`p ${on ? 'hit' : ''}`}>{row.label}</td>
      <td className={`f ${on ? 'hit' : ''}`}>{row.show ?? row.text}</td>
    </>
  )
}
