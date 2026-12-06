// Ответ о личной форме глагола — лицо и форма (docs/ex-conj.md, docs/ex-pret.md): общее спряжения в Präsens и
// Präteritum — выбор лица показа, проверка и чтение написанного; формы — w.pres или w.past по времени.
import { type Last } from './srs.ts'
import { same } from './text.ts'
import { askOf, type How, speaks, type Verb } from './types.ts'
import { PERSONS, type Person, type Tense, at, gapForm, isPerson, withPronoun } from './verb.ts'

// ответ: лицо и выбранная форма
export type Finite = { p: Person; f: string }

// лицо из записи журнала: «2s:fährst», у раскладки — первое неверное («2s:fahrt,2p:fährt»; до разделителя-запятой
// писался пробел — лицо всё равно первое до «:»); старая запись без лица — null
export function personOf(given: string): Person | null {
  const p = given.split(':')[0]
  return isPerson(p) ? p : null
}

// лицо среди all по весам: после ошибки — то же; иначе среди first (первый показ), если среди них есть из only
export function askAmong(all: Person[], first: Person[], weigh: (p: Person) => number, last: Last | undefined, r: number, only?: string[]): Person {
  const again = last && !last.ok ? personOf(last.given) : null
  if (again && all.includes(again)) return again
  const some = (first.length > 0 ? first : all).filter((p) => !only || only.includes(p))
  const ps = some.length > 0 ? some : all
  const total = ps.reduce((n, p) => n + weigh(p), 0)
  let x = r * total
  for (const p of ps) if ((x -= weigh(p)) < 0) return p
  return ps[ps.length - 1]!
}

// любая форма лица засчитывается: backst и bäckst
export const rightIn = (t: Tense) => (w: Verb, a: Finite) => w[t][at(a.p)]!.includes(a.f)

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

export const readIn =
  (t: Tense) =>
  (w: Verb, said: string, q: string | undefined, how: How = 'word+write'): Finite => {
    const p = q as Person
    const text = speaks(how) ? unsay(said, p) : said
    const forms = [p, ...PERSONS.filter((x) => x !== p)].flatMap((x) => w[t][at(x)]!.map((f) => [x, f] as const))
    const hit = forms.find(
      ([x, f]) => same(text, f) || (phrased(w, how) && same(text, gapForm(w, f))) || (w.refl && x === p && same(text, withPronoun(f, x))),
    )
    return { p, f: hit?.[1] ?? text.trim() }
  }
