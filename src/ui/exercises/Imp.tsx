// Данные упражнения «Imperativ» для общих частей экрана (docs/ex-imp.md). Строка вопроса — кому и что стоит вокруг
// глагола: «du: ___ auf!», «Sie: ___ Sie!»; варианты — глагол трёх лиц и Präsens du; таблица разбора — три лица.
import { type Imp as A, IMP, type ImpPerson, duStem, full, impOptions, impPersons, main, rest, right, verbOf, imp as ex } from '../../core/exercises/imp.ts'
import type { Verb } from '../../core/types.ts'
import { lemmaOf, vowelChange } from '../../core/verb.ts'
import { Art } from '../answer/Art.tsx'
import { FormsTable, hits } from '../answer/FormsTable.tsx'
import { type Note, type View, screen } from '../answer/view.ts'

const say = (w: Verb, p: ImpPerson, f = main(w, p)) => `${full(w, p, f)}!`

// строка вопроса: пропуск, после ответа в нём верный глагол (выбранный, если он верен: fahre); приставка подчёркнута
function Ask({ w, p, given }: { w: Verb; p: ImpPerson; given: A | null }) {
  const after = rest(w, p).split(' ').filter(Boolean)
  const prt = w.sep ? after[after.length - 1] : null
  const got = given && right(w, given) ? given.f : verbOf(main(w, p))
  return (
    <>
      {p}: {given ? <Art g="v" text={got} /> : <span className="gap" aria-label="пропуск">{' '.repeat(4)}</span>}
      {after.map((x, k) => (
        <span key={k}> {k === after.length - 1 && x === prt ? <u>{x}</u> : x}</span>
      ))}
      !
    </>
  )
}

// чьё это слово: лица Imperativ, у которых оно — глагол формы; Präsens du — отдельно
const owners = (w: Verb, f: string) => impPersons(w).filter((x) => w.imp[IMP.indexOf(x)]!.some((y) => verbOf(y) === f))

// при ошибке — чья это форма и какая верная; без ошибки у du со сменой e → i — что она остаётся
function note(w: Verb, got: A[]): Note | undefined {
  const bad = got.filter((a) => !right(w, a))
  if (bad.length === 1) {
    const [{ p, f }] = bad as [A]
    const want = full(w, p, main(w, p))
    const of = owners(w, f)
    const du = verbOf(w.pres[1]?.[0] ?? '')
    if (of.length > 0) return { text: `${full(w, of[0]!, main(w, of[0]!))} — это ${of.join(' и ')}. У ${p}: ${want}`, kind: 'answer' }
    if (f === du) return { text: `${f} — это Präsens: du ${w.pres[1]![0]}. Imperativ у ${p}: ${want}`, kind: 'answer' }
    return { text: `У ${p}: ${want}`, kind: 'answer' }
  }
  if (bad.length > 1) return { text: bad.map((a) => `${a.p} — ${full(w, a.p, main(w, a.p))}`).join(', '), kind: 'answer' }
  const ch = vowelChange(w)
  const s = duStem(w)
  const one = got.length === 1 ? got[0]!.p : null
  if (one === 'du' && ch?.[0] === 'e' && [s, `${s}e`].includes(verbOf(main(w, 'du'))))
    return { text: `e → ${ch[1]} остаётся, как в du ${verbOf(w.pres[1]![0]!)}: ${say(w, 'du')}`, kind: 'form' }
  return undefined
}

const view: View<A, Verb> = {
  title: lemmaOf,
  options: (w, q) => impOptions(w).map((f) => ({ a: { p: q as ImpPerson, f }, label: f })),
  art: () => null,
  ask: (w, q, given) => (q ? <Ask w={w} p={q as ImpPerson} given={given ?? null} /> : null),
  // кому — над фразой: «Bitte ___ mir!» — du или ihr? У Sie оно во фразе
  phrase: { fill: () => 'v', cue: lemmaOf, who: (_, q) => (q && q !== 'Sie' ? q : null) },
  board: { title: null, tag: () => 'все лица', place: 'after', row: (_, q) => q ?? '', sub: () => null, said: (w, q) => say(w, q as ImpPerson) },
  facts: (w, got, q) => {
    const ps = impPersons(w)
    const p = (q as ImpPerson | undefined) ?? got[0]?.p ?? ps[0]!
    return {
      forms: (
        <FormsTable
          rows={ps.map((x) => {
            const fs = w.imp[IMP.indexOf(x)]!.map((f) => `${full(w, x, f)}!`).join(' · ')
            return { label: x, text: fs, show: <span className="mono">{fs}</span> }
          })}
          hit={hits(got, (a) => right(w, a), ps)}
        />
      ),
      note: note(w, got),
      rule: { own: <span className="mono">{say(w, p)}</span>, part: () => null, why: '' },
      example: `imp:${p}`,
      mark: 'v',
      last: true,
    }
  },
  said: (w, given, q) => say(w, given?.p ?? (q as ImpPerson | undefined) ?? impPersons(w)[0]!),
  summary: (w, q) => <span className="mono">{q ? `${q}: ${say(w, q as ImpPerson)}` : lemmaOf(w)}</span>,
}

export const imp = screen(ex, view)
