// Упражнение «Слова» (docs/ex-words.md): вход для новых слов — знакомство, потом значение кнопками, письмом, голосом.
// Ответ — id слова: варианты — другие слова базы.
import { arrange } from '../lesson.ts'
import { same } from '../text.ts'
import { type How, speaks, type Theme, type Word } from '../types.ts'
import { lemmaOf, order as verbOrder, persons } from '../verb.ts'
import type { Exercise } from './exercise.ts'

// первый перевод — на кнопке и в письме: «ехать, ездить» → «ехать»
export const first = (w: Word) => w.ru!.split(/[,;]/)[0]!.trim()
const meanings = (w: Word) => w.ru!.split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean)

// у существительных варианты одного рода: в вопросе переводом артикль не подсказывает; у слов только во мн. ч. — «pl»
const kind = (w: Word) => (w.pos === 'verb' ? 'v' : w.number === 'pl' ? 'pl' : (w.gender[0] ?? 'pl'))

const fits = (w: Word) => !!w.ru?.trim() && !('words' in w.skip) && (w.pos !== 'verb' || persons(w).length > 0)

// база «Слов» (Exercise.use): слова, их значения, тема и первые переводы, общие у нескольких слов
let lexicon: Word[] = []
const byId = new Map<string, Word>()
const sense = new Map<string, Set<string>>()
const topic = new Map<string, string>()
let twins = new Set<string>()

export function use(all: Word[], themes: Theme[] = []): void {
  lexicon = all.filter(fits)
  byId.clear()
  sense.clear()
  topic.clear()
  for (const t of themes) for (const id of t.words) if (!topic.has(id)) topic.set(id, t.id)
  const n = new Map<string, number>()
  for (const w of lexicon) {
    byId.set(w.id, w)
    sense.set(w.id, new Set(meanings(w)))
    const f = first(w).toLowerCase()
    n.set(f, (n.get(f) ?? 0) + 1)
  }
  twins = new Set([...n].filter(([, k]) => k > 1).map(([f]) => f))
}

export const wordOf = (id: string): Word | undefined => byId.get(id)

// три других слова: та же часть речи (у существительных — и род); та же тема, если в ней хватает (тема слова видна под
// вопросом — из другой темы вариант отпадал бы сам), иначе тот же уровень; ни одного общего значения с верным (Oma и
// Großmutter — «бабушка» — вместе не встанут). r ∈ [0, 1) — выбор этого показа
export function others(w: Word, r: number): Word[] {
  const mine = sense.get(w.id) ?? new Set(meanings(w))
  const ok = (x: Word) => x.id !== w.id && kind(x) === kind(w) && ![...(sense.get(x.id) ?? [])].some((m) => mine.has(m))
  const t = topic.get(w.id)
  const mates = t ? lexicon.filter((x) => ok(x) && topic.get(x.id) === t) : []
  const near = mates.length >= 3 ? mates : lexicon.filter((x) => ok(x) && x.level === w.level)
  return arrange(near.length >= 3 ? near : lexicon.filter(ok), r).slice(0, 3)
}

// написать можно только однозначное: первый перевод не первый ни у одного другого слова — иначе верных ответов два
const forms = (w: Word) => (w.pos === 'verb' && w.refl ? [lemmaOf(w), w.lemma] : [w.lemma])

// написанное — id слова, если совпало с ним; голосом артикль можно сказать: «der Tisch» → Tisch
export function read(w: Word, text: string, how: How): string {
  const said = speaks(how) ? text.trim().replace(/^(der|die|das)\s+/i, '') : text
  return forms(w).some((f) => same(said, f)) ? w.id : text.trim()
}

export const words: Exercise<string, Word> = {
  id: 'words',
  title: 'Слова',
  entry: true,
  pos: 'base',
  fits: (w: Word): w is Word => fits(w),
  check: (w, a) => a === w.id,
  key: (a) => a,
  hows: ['intro', 'word', 'ru', 'listen', 'ru+write', 'ru+speak'],
  written: (w) => (twins.has(first(w).toLowerCase()) ? [] : forms(w).slice(0, 1)),
  read: (w, text, _q, how) => read(w, text, how),
  field: 'ru',
  // порядок новых глаголов — полосами частотности и по классу (бывший порядок спряжения, docs/ex-conj.md)
  order: (w) => (w.pos === 'verb' ? verbOrder(w) : 0),
  mix: true,
  use,
}
