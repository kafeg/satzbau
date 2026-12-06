// Упражнение «Imperativ» (docs/ex-imp.md): карточка — глагол, вопрос показа — кому: du, ihr или Sie. В пропуск — одно
// слово, глагол: остальное (приставка, Sie, sich) стоит в строке вопроса или во фразе.
import { type Last } from '../srs.ts'
import { same } from '../text.ts'
import type { Verb, Word } from '../types.ts'
import { REFLEXIVE } from '../verb.ts'
import { type Exercise, FORM_HOWS } from './exercise.ts'

// лица Imperativ в порядке Verb.imp
export const IMP = ['du', 'ihr', 'Sie'] as const
export type ImpPerson = (typeof IMP)[number]
const isImp = (x: unknown): x is ImpPerson => IMP.includes(x as ImpPerson)
const idx = (p: ImpPerson) => IMP.indexOf(p)

// ответ: кому и выбранный глагол — первое слово формы (fahr, stehen)
export type Imp = { p: ImpPerson; f: string }

export const verbOf = (f: string) => f.split(' ')[0]!
export const main = (w: Verb, p: ImpPerson) => w.imp[idx(p)]![0]!
// возвратное местоимение лица: Freu dich! Freut euch! Freuen Sie sich!
const PRONOUN: Record<ImpPerson, string> = { du: REFLEXIVE['2s'], ihr: REFLEXIVE['2p'], Sie: REFLEXIVE['3p'] }

// форма целиком, у возвратного — с местоимением после глагола и Sie: «freu dich», «zieh dich an», «ziehen Sie sich an»
export function full(w: Verb, p: ImpPerson, f: string): string {
  if (!w.refl) return f
  const ws = f.split(' ')
  const at = p === 'Sie' && ws[1] === 'Sie' ? 2 : 1
  return [...ws.slice(0, at), PRONOUN[p], ...ws.slice(at)].join(' ')
}

// что стоит вокруг глагола: «auf», «Sie», «Sie sich an»
export const rest = (w: Verb, p: ImpPerson) => full(w, p, main(w, p)).split(' ').slice(1).join(' ')

// кому можно сказать: лица с формой
export const impPersons = (w: Verb): ImpPerson[] => IMP.filter((p) => w.imp[idx(p)]!.length > 0)

// варианты — глагол трёх лиц и Präsens du (fährst — ошибка «-st оставили»), без повторов
export function impOptions(w: Verb): string[] {
  return [...new Set([...impPersons(w).map((p) => verbOf(main(w, p))), ...(w.pres[1]?.[0] ? [verbOf(w.pres[1][0])] : [])])]
}

// основа du по Präsens, как du_stem в tools/lib/hints.py: du без -st; где du = er (liest), — без -t; arbeitest → arbeit
export function duStem(w: Verb): string {
  const d = verbOf(w.pres[1]?.[0] ?? '')
  const er = verbOf(w.pres[2]?.[0] ?? '')
  return d === er ? d.slice(0, -1) : d.endsWith('est') && er.endsWith('et') ? d.slice(0, -3) : d.slice(0, -2)
}

// вес лица: у du всё правило (без -st, умлаут, e → i), ihr и Sie почти повторяют Präsens и инфинитив; во фразах Tatoeba
// du 57 %, Sie 24 %, ihr 19 %
const WEIGHT: Record<ImpPerson, number> = { du: 3, ihr: 1, Sie: 1 }

export function personOf(given: string): ImpPerson | null {
  const p = given.split(':')[0]
  return isImp(p) ? p : null
}

// кому в показе: после ошибки — то же; иначе по весам среди only, r ∈ [0, 1)
export function ask(w: Verb, last: Last | undefined, r: number, only?: string[]): ImpPerson {
  const all = impPersons(w)
  const again = last && !last.ok ? personOf(last.given) : null
  if (again && all.includes(again)) return again
  const some = all.filter((p) => !only || only.includes(p))
  const ps = some.length > 0 ? some : all
  let x = r * ps.reduce((n, p) => n + WEIGHT[p], 0)
  for (const p of ps) if ((x -= WEIGHT[p]) < 0) return p
  return ps[ps.length - 1]!
}

// любая форма лица засчитывается: fahr и fahre
export const right = (w: Verb, a: Imp) => w.imp[idx(a.p)]!.some((f) => verbOf(f) === a.f)

// написанное или сказанное (без знаков): глагол или форма целиком (с приставкой, Sie, sich) — какого лица; совпало с
// Präsens du — оно; иначе как написано: тогда check неверен, а разбор скажет, чья это форма
export function read(w: Verb, text: string, q: string | undefined): Imp {
  const p = q as ImpPerson
  for (const x of [p, ...IMP.filter((y) => y !== p)])
    for (const f of w.imp[idx(x)]!) if ([verbOf(f), f, full(w, x, f)].some((v) => same(text, v))) return { p, f: verbOf(f) }
  const du = w.pres[1]?.[0]
  if (du && (same(text, du) || same(text, verbOf(du)))) return { p, f: verbOf(du) }
  return { p, f: text.trim() }
}

export const imp: Exercise<Imp, Verb> = {
  id: 'imp',
  title: 'Imperativ',
  pos: 'verb',
  // безличные (es regnet: Verb.asked) — без Imperativ
  fits: (w: Word): w is Verb => w.pos === 'verb' && !w.asked && impPersons(w).length > 0 && !('imp' in w.skip),
  check: right,
  key: (a) => `${a.p}:${a.f}`,
  hows: FORM_HOWS,
  // в пропуск пишут глагол: приставка и Sie уже стоят в строке вопроса (форма целиком тоже верна — read)
  text: {
    forms: (w, q) => [...new Set((q ? w.imp[idx(q as ImpPerson)]! : impPersons(w).flatMap((p) => w.imp[idx(p)]!)).map(verbOf))],
    read,
  },
  field: 'imp',
  ask,
  asks: impPersons,
  mix: true,
}
