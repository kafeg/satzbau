// Данные упражнения «Präteritum» для общих частей экрана (docs/ex-pret.md): как у спряжения, формы — Präteritum
// (war, warst, war, waren, wart, waren). Вопрос с меткой времени: у того же глагола в спряжении вопрос тот же — «du …?».
import { type Finite as A, phrased } from '../../core/finite.ts'
import { right, pret as ex } from '../../core/exercises/pret.ts'
import type { Verb } from '../../core/types.ts'
import { ASK, PERSONS, type Person, SHORT, at, formsOf, gapForm, lemmaOf, persons, withPronoun } from '../../core/verb.ts'
import { personBoard, personsTable } from '../answer/Persons.tsx'
import { type Note, type View, screen } from '../answer/view.ts'

const TENSE = 'Präteritum'
const main = (w: Verb, p: Person) => w.past[at(p)]![0]!
const shown = (w: Verb, p: Person, got: A[]) => got.find((a) => a.p === p && right(w, a))?.f ?? main(w, p)
const full = (w: Verb, p: Person, f: string) => (w.refl ? withPronoun(f, p) : f)
const spoken = (w: Verb, p: Person) => `${SHORT[p]} ${full(w, p, main(w, p))}`

// при ошибке — чья это форма и какая верная: «waren — это wir и sie. У ihr: wart»; написанное Präsens — что это Präsens
function note(w: Verb, got: A[]): Note | undefined {
  const bad = got.filter((a) => !right(w, a))
  if (bad.length > 1) return { text: bad.map((a) => `${ASK[a.p]} — ${main(w, a.p)}`).join(', '), kind: 'answer' }
  const [one] = bad
  if (!one) return undefined
  const { p, f } = one
  const owners = PERSONS.filter((x) => w.past[at(x)]!.includes(f)).map((x) => SHORT[x])
  const pres = PERSONS.filter((x) => w.pres[at(x)]!.includes(f)).map((x) => SHORT[x])
  const whose = owners.length > 0 ? `${f} — это ${owners.join(' и ')}. ` : pres.length > 0 ? `${f} — это Präsens. ` : ''
  return { text: `${whose}У ${ASK[p]}: ${main(w, p)}`, kind: 'answer' }
}

const view: View<A, Verb> = {
  title: lemmaOf,
  options: (w, q, how) => formsOf(w, 'past').map((f) => ({ a: { p: q as Person, f }, label: how && phrased(w, how) ? gapForm(w, f) : f })),
  art: () => null,
  ask: (_, q) => (q ? `${ASK[q as Person]} …? · ${TENSE}` : null),
  phrase: { fill: () => 'v', cue: lemmaOf, who: () => TENSE },
  board: personBoard(TENSE, spoken),
  facts: (w, got, q) => {
    const ps = persons(w, 'past')
    const p = (q as Person | undefined) ?? got[0]?.p ?? ps[0]!
    return {
      forms: personsTable({ ps, got, ok: (a) => right(w, a), text: (x) => full(w, x, shown(w, x, got)), show: (x) => <span className="mono">{full(w, x, shown(w, x, got))}</span> }),
      note: note(w, got),
      label: 'в разговоре прошедшее у этого глагола — Präteritum, у большинства глаголов — Perfekt',
      rule: { own: <span className="mono">{main(w, p)}</span>, part: () => null, why: '' },
      example: `past:${p}`,
      mark: 'v',
      last: true,
    }
  },
  said: (w, given) => spoken(w, given?.p ?? persons(w, 'past')[0]!),
  summary: (w, q) => <span className="mono">{q ? spoken(w, q as Person) : lemmaOf(w)}</span>,
}

export const pret = screen(ex, view)
