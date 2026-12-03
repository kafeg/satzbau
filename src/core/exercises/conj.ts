// Упражнение «Спряжение в Präsens» (docs/ex-conj.md): карточка — глагол, лицо выбирается на каждый показ.
import { type Last } from '../srs.ts'
import { same } from '../text.ts'
import { askOf, type How, speaks, type Verb, type Word } from '../types.ts'
import { PERSONS, type Person, at, gapForm, infinitive, isPerson, persons, presForms, verbClass, withPronoun } from '../verb.ts'
import type { Exercise } from './exercise.ts'

// ответ: лицо и выбранная форма
export type Conj = { p: Person; f: string }

// вес лица в выборе: du и er чаще всего (у сильных там смена гласной); wir и sie, где форма — инфинитив, реже:
// такие лёгкие показы раздувают устойчивость FSRS, а ученик всё же должен увидеть, что там инфинитив
const WEIGHT: Record<Person, number> = { '1s': 2, '2s': 3, '3s': 3, '1p': 2, '2p': 2, '3p': 2 }
export const weight = (w: Verb, p: Person) => (p[1] === 'p' && p !== '2p' && infinitive(w, p) ? 1 : WEIGHT[p])

// лицо из записи журнала: «2s:fährst», у раскладки — первое неверное («2s:fahrt,2p:fährt»; до разделителя-запятой
// писался пробел — лицо всё равно первое до «:»); старая запись без лица — null
export function personOf(given: string): Person | null {
  const p = given.split(':')[0]
  return isPerson(p) ? p : null
}

// лицо показа: после ошибки — то же, что спросили; иначе по весам среди only (если среди них есть лица глагола), r ∈ [0, 1).
// Первый показ (ответов ещё нет) — без лиц, где форма равна инфинитиву: ответ просто повторял бы слово с карточки
// (у неправильных такого нет: wir sind)
export function ask(w: Verb, last: Last | undefined, r: number, only?: string[]): Person {
  const all = persons(w)
  const again = last && !last.ok ? personOf(last.given) : null
  if (again && all.includes(again)) return again
  const first = last ? all : all.filter((p) => verbClass(w).cls === 'irregular' || !infinitive(w, p))
  const some = (first.length > 0 ? first : all).filter((p) => !only || only.includes(p))
  const ps = some.length > 0 ? some : all
  const total = ps.reduce((n, p) => n + weight(w, p), 0)
  let x = r * total
  for (const p of ps) if ((x -= weight(w, p)) < 0) return p
  return ps[ps.length - 1]!
}

// любая форма лица засчитывается: backst и bäckst
export const right = (w: Verb, a: Conj) => w.pres[at(a.p)]!.includes(a.f)

// написанное — форма: у возвратного и с местоимением этого лица (freust dich); совпало с формой глагола — она
// (сначала спрошенного лица), иначе — как написано: тогда check неверен, а разбор скажет, чья это форма, если она чья-то
// голосом местоимение вопроса можно сказать: «Du fährst» → fährst (в начале или в конце, sie/Sie — любое)
const SUBJECT: Record<Person, string[]> = { '1s': ['ich'], '2s': ['du'], '3s': ['er', 'sie', 'es', 'man'], '1p': ['wir'], '2p': ['ihr'], '3p': ['sie'] }
function unsay(text: string, p: Person): string {
  const ws = text.trim().split(/\s+/)
  const own = (x: string | undefined) => !!x && SUBJECT[p].includes(x.toLowerCase())
  if (ws.length > 1 && own(ws[0])) ws.shift()
  else if (ws.length > 1 && own(ws[ws.length - 1])) ws.pop()
  return ws.join(' ')
}

// во фразе у отделяемого пишут и говорят основу (приставка уже стоит во фразе): «stehst» — это stehst auf
export const phrased = (w: Verb, how: How) => askOf(how) === 'phrase' && w.sep

export function read(w: Verb, said: string, q: string | undefined, how: How = 'word+write'): Conj {
  const p = q as Person
  const text = speaks(how) ? unsay(said, p) : said
  const forms = [p, ...PERSONS.filter((x) => x !== p)].flatMap((x) => w.pres[at(x)]!.map((f) => [x, f] as const))
  const hit = forms.find(
    ([x, f]) => same(text, f) || (phrased(w, how) && same(text, gapForm(w, f))) || (w.refl && x === p && same(text, withPronoun(f, x))),
  )
  return { p, f: hit?.[1] ?? text.trim() }
}

export const conj: Exercise<Conj, Verb> = {
  id: 'conj',
  title: 'Спряжение в Präsens',
  pos: 'verb',
  fits: (w: Word): w is Verb => w.pos === 'verb' && persons(w).length > 0 && !('conj' in w.skip),
  check: right,
  key: (a) => `${a.p}:${a.f}`,
  hows: ['word', 'phrase', 'board', 'word+write', 'phrase+write', 'word+speak', 'phrase+speak'],
  // без вопроса показа (лицо ещё не выбрано) — все формы: есть ли что писать
  written: (w, q, how) => (q ? w.pres[at(q as Person)]! : presForms(w)).map((f) => (phrased(w, how) ? gapForm(w, f) : f)),
  read,
  field: 'pres',
  ask,
  asks: persons,
  mix: true,
}
