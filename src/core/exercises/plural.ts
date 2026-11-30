// Упражнение «Множественное число» (docs/ex-plural.md): тип формы — окончание и умлаут.
import { NO_PLURAL, same } from '../text.ts'
import { type How, askOf, type Noun, speaks, type Word } from '../types.ts'
import type { Exercise } from './exercise.ts'

export type Ending = 'e' | 'er' | 'en' | 's' | ''
export const LABEL: Record<Ending, string> = { e: '-e', er: '-er', en: '-(e)n', s: '-s', '': '—' }

// ответ: тип формы; end: null — «kein Pl.», множественного у слова нет. form — ответ письмом: написанное (тип — его,
// если оно разбирается; Museen и опечатка не разбираются — end: null), проверяется по самой форме
export type Pl = { uml: boolean; end: Ending | null; form?: string }
// форма разобрана: где умлаут (индекс буквы или -1) и сколько букв окончания в конце
export type Parse = { uml: boolean; end: Ending; at: number; tail: number }

const UML: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' }

// варианты основы с одним умлаутом; au → äu, а u в eu и äu не умлаутируется (Freund → Freunde)
function umlauted(lemma: string): [string, number][] {
  const out: [string, number][] = []
  for (let i = 0; i < lemma.length; i++) {
    const u = UML[lemma[i]!]
    if (!u || (lemma[i] === 'u' && /[aeä]/i.test(lemma[i - 1] ?? ''))) continue
    out.push([lemma.slice(0, i) + u + lemma.slice(i + 1), i])
  }
  return out
}

export function canUmlaut(lemma: string): boolean {
  return umlauted(lemma).length > 0
}

// восемь готовых типов — варианты ответа; с умлаутом бывают только -e, -er и без окончания
export const TYPES: Pl[] = [
  { uml: false, end: 'e' }, { uml: true, end: 'e' }, { uml: false, end: 'er' }, { uml: true, end: 'er' },
  { uml: false, end: 'en' }, { uml: false, end: 's' }, { uml: false, end: '' }, { uml: true, end: '' },
]

export const SINGULAR: Pl = { uml: false, end: null }

// тип коротко, как на кнопке и в правилах (tools/hints.py): «-e», «¨-e», «-(e)n», «—», «¨»
export function typeLabel(p: Pl): string {
  if (p.end === null) return NO_PLURAL
  return p.uml && p.end === '' ? '¨' : `${p.uml ? '¨' : ''}${LABEL[p.end]}`
}

// варианты для слова: умлаутные — только если в слове есть a, o, u; «kein Pl.» — всегда, последней: это тоже ответ
export function typesFor(lemma: string): Pl[] {
  return [...(canUmlaut(lemma) ? TYPES : TYPES.filter((t) => !t.uml)), SINGULAR]
}

// окончание формы после основы: -(e)n включает -n и -nen (Lehrerin → Lehrerinnen),
// -e — и с удвоением s (Bus → Busse, Ergebnis → Ergebnisse)
function ending(stem: string, form: string): [Ending, number] | null {
  if (!form.startsWith(stem)) return null
  const t = form.slice(stem.length)
  if (t === '') return ['', 0]
  if (t === 'e' || (t === 'se' && stem.endsWith('s'))) return ['e', t.length]
  if (t === 'er') return ['er', 2]
  if (t === 'n' || t === 'en' || (t === 'nen' && stem.endsWith('in'))) return ['en', t.length]
  if (t === 's') return ['s', 1]
  return null
}

export function parse(lemma: string, form: string): Parse | null {
  const plain = ending(lemma, form)
  if (plain) return { uml: false, end: plain[0], at: -1, tail: plain[1] }
  for (const [stem, at] of umlauted(lemma)) {
    const e = ending(stem, form)
    // с умлаутом бывают только -e, -er и без окончания
    if (e && (e[0] === 'e' || e[0] === 'er' || e[0] === '')) return { uml: true, end: e[0], at, tail: e[1] }
  }
  return null
}

// формы, тип которых засчитывается: во фразе с пропуском — только форма пропуска plural[0] (tools/clozes.py), иначе любая
export const counted = (w: Noun, how: How) => (askOf(how) === 'phrase' ? w.plural.slice(0, 1) : w.plural)

// кнопками ответить можно, если тип первой формы — один из восьми, или множественного нет (Museum → Museen — только письмом)
export const chooses = (w: Noun) => w.plural.length === 0 || parse(w.lemma, w.plural[0]!) !== null

// написанное — ответ: совпало с формой слова — эта форма и её тип; иначе — как написано. Голосом артикль можно сказать:
// «die Bücher» → Bücher
export function read(w: Noun, text: string, how: How = 'word+write'): Pl {
  const said = speaks(how) ? text.trim().replace(/^die\s+/i, '') : text
  const f = w.plural.find((x) => same(said, x)) ?? said.trim()
  const p = parse(w.lemma, f)
  return { uml: p?.uml ?? false, end: p?.end ?? null, form: f }
}

export function right(w: Noun, a: Pl, how: How): boolean {
  if (a.form !== undefined) return counted(w, how).some((f) => same(a.form!, f))
  if (a.end === null || w.plural.length === 0) return a.end === null && w.plural.length === 0
  return counted(w, how).some((f) => {
    const p = parse(w.lemma, f)
    return p !== null && p.end === a.end && p.uml === a.uml
  })
}

export const plural: Exercise<Pl> = {
  id: 'plural',
  title: 'Множественное число',
  after: 'gender',
  // форма вне восьми типов (Museum → Museen) — только письмом: кнопки — типы, а не слова; слово без
  // множественного (plural: [] подтверждён словарём) — только кнопками, ответ «kein Pl.»: писать нечего
  pos: 'noun',
  fits: (w: Word): w is Noun => w.pos === 'noun' && w.number === 'sg' && w.gender.length > 0 && !('plural' in w.skip),
  check: right,
  key: (a) => (a.end === null ? 'none' : `${a.uml ? 'uml+' : ''}${a.end || '0'}`),
  hows: ['word', 'phrase', 'word+write', 'phrase+write', 'word+speak', 'phrase+speak'],
  written: (w, _q, how) => counted(w, how),
  read: (w, text, _q, how) => read(w, text, how),
  chooses,
  field: 'plural',
}
