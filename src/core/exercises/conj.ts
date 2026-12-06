// Упражнение «Спряжение в Präsens» (docs/ex-conj.md): карточка — глагол, лицо выбирается на каждый показ.
import { type Finite, askAmong, phrased, readIn, rightIn } from '../finite.ts'
import { type Last } from '../srs.ts'
import type { Verb, Word } from '../types.ts'
import { type Person, at, formsOf, gapForm, infinitive, persons, verbClass } from '../verb.ts'
import { type Exercise, FORM_HOWS } from './exercise.ts'

export { personOf, phrased } from '../finite.ts'
// ответ: лицо и выбранная форма
export type Conj = Finite
export const right = rightIn('pres')
export const read = readIn('pres')

// вес лица в выборе: du и er чаще всего (у сильных там смена гласной); wir и sie, где форма — инфинитив, реже:
// такие лёгкие показы раздувают устойчивость FSRS, а ученик всё же должен увидеть, что там инфинитив
const WEIGHT: Record<Person, number> = { '1s': 2, '2s': 3, '3s': 3, '1p': 2, '2p': 2, '3p': 2 }
export const weight = (w: Verb, p: Person) => (p[1] === 'p' && p !== '2p' && infinitive(w, p) ? 1 : WEIGHT[p])

// лицо показа: после ошибки — то же, что спросили; иначе по весам среди only (если среди них есть лица глагола), r ∈ [0, 1).
// Первый показ (ответов ещё нет) — без лиц, где форма равна инфинитиву: ответ просто повторял бы слово с карточки
// (у неправильных такого нет: wir sind)
export function ask(w: Verb, last: Last | undefined, r: number, only?: string[]): Person {
  const all = persons(w)
  const first = last ? all : all.filter((p) => verbClass(w).cls === 'irregular' || !infinitive(w, p))
  return askAmong(all, first, (p) => weight(w, p), last, r, only)
}


export const conj: Exercise<Conj, Verb> = {
  id: 'conj',
  title: 'Спряжение в Präsens',
  pos: 'verb',
  fits: (w: Word): w is Verb => w.pos === 'verb' && persons(w).length > 0 && !('conj' in w.skip),
  check: right,
  key: (a) => `${a.p}:${a.f}`,
  hows: FORM_HOWS,
  // без вопроса показа (лицо ещё не выбрано) — все формы: есть ли что писать
  text: {
    forms: (w, q, how) => (q ? w.pres[at(q as Person)]! : formsOf(w)).map((f) => (phrased(w, how) ? gapForm(w, f) : f)),
    read,
  },
  field: 'pres',
  ask,
  asks: persons,
  mix: true,
}
