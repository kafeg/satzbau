// Упражнение «Спряжение в Präsens» (docs/ex-conj.md): карточка — глагол, лицо выбирается на каждый показ.
import { type Last } from '../srs.ts'
import type { Verb, Word } from '../types.ts'
import { type Person, at, infinitive, isPerson, persons, verbClass } from '../verb.ts'
import type { Exercise } from './index.ts'

// ответ: лицо и выбранная форма
export type Conj = { p: Person; f: string }

// вес лица в выборе: du и er чаще всего (у сильных там смена гласной); wir и sie, где форма — инфинитив, реже:
// такие лёгкие показы раздувают устойчивость FSRS, а ученик всё же должен увидеть, что там инфинитив
const WEIGHT: Record<Person, number> = { '1s': 2, '2s': 3, '3s': 3, '1p': 2, '2p': 2, '3p': 2 }
export const weight = (w: Verb, p: Person) => (p[1] === 'p' && p !== '2p' && infinitive(w, p) ? 1 : WEIGHT[p])

// лицо из записи журнала: «2s:fährst», у раскладки — первое неверное («2s:fahrst 2p:fährt»); старая запись без лица — null
export function personOf(given: string): Person | null {
  const p = given.split(/[: ]/)[0]
  return isPerson(p) ? p : null
}

// лицо показа: после ошибки — то же, что спросили; иначе по весам среди only (если среди них есть лица глагола), r ∈ [0, 1)
export function ask(w: Verb, last: Last | undefined, r: number, only?: string[]): Person {
  const all = persons(w)
  const again = last && !last.ok ? personOf(last.given) : null
  if (again && all.includes(again)) return again
  const some = all.filter((p) => !only || only.includes(p))
  const ps = some.length > 0 ? some : all
  const total = ps.reduce((n, p) => n + weight(w, p), 0)
  let x = r * total
  for (const p of ps) if ((x -= weight(w, p)) < 0) return p
  return ps[ps.length - 1]!
}

// любая форма лица засчитывается: backst и bäckst
export const right = (w: Verb, a: Conj) => w.pres[at(a.p)]!.includes(a.f)

// порядок новых (docs/ex-conj.md): sein, haben, неправильные → слабые и все без смены гласной → со сменой гласной
export function order(w: Verb): number {
  if (w.lemma === 'sein') return 0
  if (w.lemma === 'haben') return 1
  const c = verbClass(w)
  return c.cls === 'irregular' ? 2 : c.vowel ? 4 : 3
}

export const conj: Exercise<Conj, Verb> = {
  id: 'conj',
  title: 'Спряжение в Präsens',
  pos: 'verb',
  fits: (w: Word): w is Verb => w.pos === 'verb' && persons(w).length > 0 && !('conj' in w.skip),
  check: right,
  key: (a) => `${a.p}:${a.f}`,
  hows: ['word', 'phrase', 'board'],
  field: 'pres',
  ask,
  asks: persons,
  order,
}
