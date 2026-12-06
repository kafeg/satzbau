// Глагол по лицам в общих частях экрана (спряжение, Präteritum): таблица лиц в разборе и раскладка «все лица».
import type { ReactNode } from 'react'
import type { Verb } from '../../core/types.ts'
import { type Person, PRONOUN } from '../../core/verb.ts'
import { FormsTable, hits } from './FormsTable.tsx'
import type { View } from './view.ts'

// строка — местоимение и форма лица (text — для ширины столбцов, show — как её нарисовать); спрошенные — выделены;
// сразу элемент таблицы: тесты экранов читают его rows и hit
export function personsTable<A extends { p: string }>(props: { ps: Person[]; got: A[]; ok: (a: A) => boolean; text: (p: Person) => string; show: (p: Person) => ReactNode }) {
  const { ps, got, ok, text, show } = props
  return <FormsTable rows={ps.map((x) => ({ label: PRONOUN[x], text: text(x), show: show(x) }))} hit={hits(got, ok, ps)} />
}

// раскладка «все лица»: одна карточка, строка — лицо, форма после него; tag — метка над раскладкой
export const personBoard = (tag: string, said: (w: Verb, p: Person) => string): NonNullable<View<unknown, Verb>['board']> => ({
  title: null,
  tag: () => tag,
  place: 'after',
  row: (_, q) => PRONOUN[q as Person],
  sub: () => null,
  said: (w, q) => said(w, q as Person),
})
