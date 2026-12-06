// Данные упражнения «Perfekt» для общих частей экрана (docs/ex-perf.md). Строка вопроса — от подачи: кнопками
// «er ___ gemacht.» (Partizip II виден, приставка подчёркнута), письмом «er ___ ___.»; кнопки — hat и ist, во фразе — та же
// форма двух глаголов (sind / haben). Разбор: таблица Präsens и Perfekt, правила aux, Partizip II и ge.
import { type Aux, AUX, type Perf as A, counter, er, partOf, perfekt, pps, prefix, right, subject, perf as ex } from '../../core/exercises/perf.ts'
import { type How, askOf, texted, type Verb } from '../../core/types.ts'
import { lemmaOf } from '../../core/verb.ts'
import { Art } from '../answer/Art.tsx'
import { FormsTable } from '../answer/FormsTable.tsx'
import { type Note, type View, screen } from '../answer/view.ts'

const phrased = (how: How) => askOf(how) === 'phrase'
const gap = <span className="gap" aria-label="пропуск">{' '.repeat(4)}</span>
// основной Perfekt: «hat gemacht», «ist gegangen»
const main = (w: Verb) => perfekt(w, er(w.aux[0]!), pps(w)[0]!)

// Partizip II, отделяемая приставка подчёркнута: aufgestanden
function Pp({ w, pp }: { w: Verb; pp: string }) {
  const p = prefix(w)
  return p && pp.startsWith(p) ? (
    <>
      <u>{p}</u>
      {pp.slice(p.length)}
    </>
  ) : (
    <>{pp}</>
  )
}

// строка вопроса: после ответа в пропусках — ответ, если он верен (hat у fahren), иначе основной
function Ask({ w, how, given }: { w: Verb; how: How; given: A | null }) {
  const ok = !!given && right(w, given, how)
  const aux = (ok && given.aux) || w.aux[0]!
  const pp = (ok && given.pp) || pps(w)[0]!
  const write = texted(how)
  return (
    <>
      {subject(w)} {given ? <Art g="v" text={er(aux as Aux)} /> : gap} {w.refl && 'sich '}
      {write && !given ? gap : write ? <Art g="v" text={pp} /> : <Pp w={w} pp={pp} />}.
    </>
  )
}

// Präsens и Perfekt формы er: «er fährt», «er ist · hat gefahren»; приставка серым
function Row({ w, aux }: { w: Verb; aux?: Aux[] }) {
  const p = prefix(w)
  const pres = w.pres[2]?.[0] ?? ''
  const [v, ...rest] = pres.split(' ')
  const pp = pps(w)[0]!
  return (
    <span className="mono">
      {subject(w)}{' '}
      {aux ? (
        <>
          {aux.map(er).join(' · ')} {w.refl && 'sich '}
          {p && pp.startsWith(p) ? (
            <>
              <span className="prt">{p}</span>
              {pp.slice(p.length)}
            </>
          ) : (
            pp
          )}
        </>
      ) : (
        <>
          {v}
          {w.refl && ' sich'}
          {rest.length > 0 && <span className="prt"> {rest.join(' ')}</span>}
        </>
      )}
    </span>
  )
}

// при ошибке — какая часть неверна и как верно; у глагола с двумя aux без фразы — что верны оба, основной первым
function note(w: Verb, a: A | undefined, how: How): Note | undefined {
  if (!a) return undefined
  const ph = phrased(how)
  const auxBad = a.aux !== null && !(ph ? a.aux === w.aux[0] : (w.aux as string[]).includes(a.aux))
  const ppBad = a.pp !== null && !(ph ? a.pp === pps(w)[0] : pps(w).includes(a.pp))
  const want = er(w.aux[0]!)
  if (auxBad && ppBad) return { text: `У ${w.lemma}: ${subject(w)} ${main(w)}`, kind: 'answer' }
  if (auxBad && a.pp !== null) return { text: `${a.pp} — верно; у ${w.lemma} — ${want}`, kind: 'answer' }
  if (auxBad) return { text: `У ${w.lemma} — ${want}: ${subject(w)} ${main(w)}`, kind: 'answer' }
  if (ppBad && a.aux !== null) return { text: `${er(a.aux as Aux)} — верно; Partizip II — ${pps(w)[0]}`, kind: 'answer' }
  if (!ph && w.aux.length > 1 && a.aux !== null)
    return { text: `У ${w.lemma} — и ${w.aux.map(er).join(', и ')}. Основное: ${subject(w)} ${main(w)}`, kind: 'form' }
  return undefined
}

const view: View<A, Verb> = {
  title: lemmaOf,
  // во фразе — форма из пропуска и та же форма другого глагола: sind / haben
  options: (_w, _q, how, _mix, phrase) => {
    const c = how && phrased(how) && phrase ? counter(phrase.gap.text) : null
    return AUX.map((x) => ({ a: { aux: x, pp: null }, label: c ? (x === c.aux ? phrase!.gap.text : c.other) : er(x) }))
  },
  art: () => null,
  ask: (w, _q, given, how) => <Ask w={w} how={how ?? 'word'} given={given ?? null} />,
  // в пропуске — форма из фразы; какой глагол — под фразой
  phrase: { fill: () => 'v', cue: lemmaOf },
  facts: (w, got, q, how) => {
    const own = <span className="mono">{`${subject(w)} ${main(w)}`}</span>
    const view = { own, part: () => null, why: '' }
    const haben = w.aux[0] === 'haben'
    // правило haben — только у глагола с haben: у gehen оно неверно, sein по правилу не объяснить (docs/ex-perf.md)
    const aux = haben ? [{ field: 'perf:aux', rule: view }] : []
    const pp = [{ field: 'perf:pp', rule: view }, { field: 'perf:ge', rule: view }]
    const isAux = (q ?? partOf(how)) === 'aux'
    return {
      forms: (
        <FormsTable
          rows={[
            { label: 'Präsens', text: `${subject(w)} ${w.pres[2]?.[0] ?? ''}`, show: <Row w={w} /> },
            { label: 'Perfekt', text: `${subject(w)} ${main(w)}`, show: <Row w={w} aux={w.aux} /> },
          ]}
          hit={[1]}
        />
      ),
      note: note(w, got[0], how),
      rule: isAux ? (haben ? view : null) : view,
      more: isAux ? pp : [pp[1]!, ...(phrased(how) ? [] : aux)],
      example: 'perf',
      mark: 'v',
      last: true,
    }
  },
  said: (w, given) => {
    const aux = given?.aux && (w.aux as string[]).includes(given.aux) ? (given.aux as Aux) : w.aux[0]!
    const pp = given?.pp && pps(w).includes(given.pp) ? given.pp : pps(w)[0]!
    return `${subject(w)} ${perfekt(w, er(aux), pp)}`
  },
  summary: (w) => <span className="mono">{`${subject(w)} ${main(w)}`}</span>,
}

export const perf = screen(ex, view)
