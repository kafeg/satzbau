// Данные упражнения «Спряжение в Präsens» для общих частей экрана (docs/ex-conj.md). Варианты — все разные формы
// этого глагола, без возвратного местоимения (оно выдало бы лицо); в таблице разбора — с ним: ich freue mich.
import { Fragment } from 'react'
import { type Conj as A, phrased, right } from '../../core/exercises/conj.ts'
import type { Verb } from '../../core/types.ts'
import { PERSONS, type Person, PRONOUN, at, gapForm, infinitive, lemmaOf, modal, persons, presForms, stem, verbClass, vowelChange, withPronoun } from '../../core/verb.ts'
import { FormsTable } from '../answer/FormsTable.tsx'
import type { Note, View } from '../answer/view.ts'

// лицо в вопросе, заметке и озвучке: коротко; «sie/Sie» — чтобы не спутать с «sie» 3 л. ед. ч.
const ASK: Record<Person, string> = { '1s': 'ich', '2s': 'du', '3s': 'er', '1p': 'wir', '2p': 'ihr', '3p': 'sie/Sie' }
const SHORT: Record<Person, string> = { ...ASK, '3p': 'sie' }

const main = (w: Verb, p: Person) => w.pres[at(p)]![0]!
// форма лица в разборе: вариант, который выбран и верен (bäckst), иначе основная
const shown = (w: Verb, p: Person, got: A[]) => got.find((a) => a.p === p && right(w, a))?.f ?? main(w, p)
const full = (w: Verb, p: Person, f: string) => (w.refl ? withPronoun(f, p) : f)
const particle = (w: Verb) => (w.sep ? main(w, '3s').split(' ').slice(1).join(' ') : '')

// форма с разметкой: смена гласной у du и er синим, отделяемая приставка серым
function Form({ w, p, f }: { w: Verb; p: Person; f: string }) {
  const [v, ...rest] = full(w, p, f).split(' ')
  const ch = p === '2s' || p === '3s' ? vowelChange(w) : null
  const i = ch ? v!.lastIndexOf(ch[1]) : -1
  const verb = i < 0 ? v : <>{v!.slice(0, i)}<span className="chg">{ch![1]}</span>{v!.slice(i + ch![1].length)}</>
  return (
    <span className="mono">
      {verb}
      {rest.map((x, k) => (
        <Fragment key={k}>
          {' '}
          <span className={w.refl && k === 0 ? undefined : 'prt'}>{x}</span>
        </Fragment>
      ))}
    </span>
  )
}

// перед окончанием вставлено -e: основа на -t, -d (arbeitest, findet) или на согласную + m, n (öffnest, atmet, rechnet)
function inserted(w: Verb, p: Person): string | null {
  const s = stem(w.lemma.slice(particle(w).replace(/ /g, '').length))
  const f = main(w, p).split(' ')[0]
  const end = p === '2s' ? 'st' : 't'
  if (f !== `${s}e${end}`) return null
  const why = 'td'.includes(s.slice(-1)) ? `основа на -${s.slice(-1)}` : `основа на согласную + ${s.slice(-1)}`
  return `${why}: перед -${end} вставляется -e`
}

// при ошибке — чья это форма и какая верная; без ошибки у отделяемого — куда уходит приставка, а во фразе с
// инфинитивом в конце (у модального) — где второй глагол; part — подчёркнутое во фразе
function note(w: Verb, got: A[], part?: string): Note | undefined {
  const bad = got.filter((a) => !right(w, a))
  if (bad.length === 1) {
    const [{ p, f }] = bad as [A]
    // чья форма — по всем лицам с формой, и у безличного (regne — это ich), хоть его и не спрашиваем
    const owners = PERSONS.filter((x) => w.pres[at(x)]!.includes(f)).map((x) => SHORT[x])
    const why = inserted(w, p)
    // написанное — ничья форма (fahrst): только какая верная
    const whose = owners.length > 0 ? `${f} — это ${owners.join(' и ')}. ` : ''
    return { text: `${whose}У ${ASK[p]}: ${main(w, p)}${why ? ` — ${why}` : ''}`, kind: 'answer' }
  }
  if (bad.length > 1) return { text: bad.map((a) => `${ASK[a.p]} — ${main(w, a.p)}`).join(', '), kind: 'answer' }
  if (w.sep) return { text: 'отделяемая приставка: в предложении уходит в конец', kind: 'form' }
  if (part && modal(w)) return { text: `второй глагол — в конце предложения, в инфинитиве: ${part}`, kind: 'form' }
  // у wir и sie форма как инфинитив — проще правила «-en» (wir wandern — тоже)
  const p = got[0]?.p
  return p && (p === '1p' || p === '3p') && infinitive(w, p) ? { text: `${SHORT[p]} ${main(w, p)} — как инфинитив`, kind: 'form' } : undefined
}

// метка класса над правилом (docs/data-model.md, «Глагол: классы»): у слабых и сильных без смены гласной её нет;
// у неправильных с ich = er (модальные, wissen) — что у них общего
function label(w: Verb): string | undefined {
  const c = verbClass(w)
  if (modal(w)) return `как у модальных: ich и er — одна форма без окончания (ich ${main(w, '1s')}, er ${main(w, '3s')})`
  if (c.cls === 'irregular') return 'неправильный глагол: формы учат наизусть'
  const ch = vowelChange(w)
  if (ch) return `сильный глагол: ${ch[0]} → ${ch[1]} у du и er`
  return c.cls === 'mixed' ? 'смешанный глагол' : undefined
}

const spoken = (w: Verb, p: Person) => `${SHORT[p]} ${full(w, p, main(w, p))}`

export const conj: View<A, Verb> = {
  title: lemmaOf,
  // во фразе у отделяемого — без приставки: она уже стоит в конце фразы
  options: (w, q, how) => presForms(w).map((f) => ({ a: { p: q as Person, f }, label: how && phrased(w, how) ? gapForm(w, f) : f })),
  art: () => null,
  ask: (_, q) => (q ? `${ASK[q as Person]} …?` : null),
  // в пропуске — форма из фразы; какой глагол — под фразой
  phrase: { fill: () => 'v', cue: lemmaOf },
  board: { title: null, tag: () => 'все лица', place: 'after', row: (_, q) => PRONOUN[q as Person], sub: () => null, said: (w, q) => spoken(w, q as Person) },
  facts: (w, got, q, _how, phrase) => {
    const ps = persons(w)
    const p = (q as Person | undefined) ?? got[0]?.p ?? ps[0]!
    return {
      forms: (
        <FormsTable
          rows={ps.map((x) => ({ label: PRONOUN[x], text: full(w, x, shown(w, x, got)), show: <Form w={w} p={x} f={shown(w, x, got)} /> }))}
          // выделены спрошенные строки: неверные, а у одного вопроса — и верный
          hit={got.filter((a) => got.length === 1 || !right(w, a)).map((a) => ps.indexOf(a.p))}
        />
      ),
      note: note(w, got, phrase?.word?.text),
      label: label(w),
      // у неправильного правила окончаний нет: подсказки в базе тоже нет (tools/hints.py)
      rule: { own: <Form w={w} p={p} f={main(w, p)} />, part: () => null, why: '' },
      example: `pres:${p}`,
      mark: 'v',
      last: true,
    }
  },
  said: (w, given) => spoken(w, given?.p ?? persons(w)[0]!),
  // ошибка — с лицом и верной формой: «du fährst»
  summary: (w, q) => <span className="mono">{q ? spoken(w, q as Person) : lemmaOf(w)}</span>,
}
