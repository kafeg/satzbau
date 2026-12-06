// Упражнение «Präteritum» (docs/ex-pret.md): карточка — глагол, у которого в разговоре прошедшее — Präteritum (sein,
// haben: Verb.preterite), вопрос показа — лицо. Ответ, проверка и чтение — как у спряжения, формы — из w.past.
import { type Finite, askAmong, phrased, readIn, rightIn } from '../finite.ts'
import { type Last } from '../srs.ts'
import type { Verb, Word } from '../types.ts'
import { type Person, at, formsOf, gapForm, persons } from '../verb.ts'
import { type Exercise, FORM_HOWS } from './exercise.ts'

export const right = rightIn('past')

// вес лица: у ich и er одна форма (war), у wir и sie — тоже (waren): du и ihr вдвое чаще, чтобы каждая форма
// спрашивалась примерно поровну
const WEIGHT: Record<Person, number> = { '1s': 1, '2s': 2, '3s': 1, '1p': 1, '2p': 2, '3p': 1 }

// лицо показа: после ошибки — то же; иначе по весам среди only (у «во фразе» — где есть фраза)
export function ask(w: Verb, last: Last | undefined, r: number, only?: string[]): Person {
  const all = persons(w, 'past')
  return askAmong(all, all, (p) => WEIGHT[p], last, r, only)
}

export const pret: Exercise<Finite, Verb> = {
  id: 'pret',
  title: 'Präteritum',
  pos: 'verb',
  fits: (w: Word): w is Verb => w.pos === 'verb' && w.preterite && persons(w, 'past').length > 0 && !('pret' in w.skip),
  check: right,
  key: (a) => `${a.p}:${a.f}`,
  hows: FORM_HOWS,
  text: {
    forms: (w, q, how) => (q ? w.past[at(q as Person)]! : formsOf(w, 'past')).map((f) => (phrased(w, how) ? gapForm(w, f) : f)),
    read: readIn('past'),
  },
  field: 'past',
  ask,
  asks: (w) => persons(w, 'past'),
  mix: true,
}
