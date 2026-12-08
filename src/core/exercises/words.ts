// Упражнение «Слова» (docs/ex-words.md): вход для новых слов — знакомство, потом значение кнопками, письмом, голосом.
// Ответ — id слова: варианты — другие слова базы.
import { arrange } from '../lesson.ts'
import { plain, same } from '../text.ts'
import { type How, isLexeme, type Lexeme, speaks, type Theme, type Word } from '../types.ts'
import { lemmaOf, order as verbOrder, persons } from '../verb.ts'
import type { Exercise } from './exercise.ts'

// первый перевод — на кнопке и в письме: «ехать, ездить» → «ехать»
export const first = (w: Lexeme) => w.ru!.split(/[,;]/)[0]!.trim()
// как слово пишется: у возвратного — и с sich
const forms = (w: Lexeme) => (w.pos === 'verb' && w.refl ? [lemmaOf(w), w.lemma] : [w.lemma])
const meanings = (w: Lexeme) => w.ru!.split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean)

// варианты той же части речи, у существительных — одного рода: в вопросе переводом артикль не подсказывает; у слов
// только во мн. ч. — «pl»
const kind = (w: Lexeme) => (w.pos !== 'noun' ? w.pos : w.number === 'pl' ? 'pl' : (w.gender[0] ?? 'pl'))

const fits = (w: Word): w is Lexeme => isLexeme(w) && !!w.ru?.trim() && !('words' in w.skip) && (w.pos !== 'verb' || persons(w).length > 0)

// база «Слов» (Exercise.use): слова, их значения, тема и слова по первому переводу
let lexicon: Lexeme[] = []
const byId = new Map<string, Lexeme>()
const sense = new Map<string, Set<string>>()
const topic = new Map<string, string>()
const byFirst = new Map<string, Lexeme[]>()
// слово курса по написанию (plain): написано другое слово — разбор скажет, чьё это значение
const byForm = new Map<string, Lexeme>()
const key = (w: Lexeme) => first(w).toLowerCase()

export function use(all: Word[], themes: Theme[] = []): void {
  lexicon = all.filter(fits)
  byId.clear()
  sense.clear()
  topic.clear()
  byFirst.clear()
  byForm.clear()
  for (const t of themes) for (const id of t.words) if (!topic.has(id)) topic.set(id, t.id)
  for (const w of lexicon) {
    byId.set(w.id, w)
    sense.set(w.id, new Set(meanings(w)))
    byFirst.set(key(w), [...(byFirst.get(key(w)) ?? []), w])
    for (const f of forms(w)) if (!byForm.has(plain(f))) byForm.set(plain(f), w)
  }
}

export const wordOf = (id: string): Lexeme | undefined => byId.get(id)

// три других слова: та же часть речи (у существительных — и род); та же тема, если в ней хватает (тема слова видна под
// вопросом — из другой темы вариант отпадал бы сам), иначе тот же уровень; ни одного общего значения с верным (Oma и
// Großmutter — «бабушка» — вместе не встанут) и другое произношение (по транскрипции Rad и Rat не различить).
// r ∈ [0, 1) — выбор этого показа
export function others(w: Lexeme, r: number): Lexeme[] {
  const mine = sense.get(w.id) ?? new Set(meanings(w))
  const ok = (x: Lexeme) =>
    x.id !== w.id && kind(x) === kind(w) && ![...(sense.get(x.id) ?? [])].some((m) => mine.has(m)) && !(w.ipa && x.ipa === w.ipa)
  const t = topic.get(w.id)
  const mates = t ? lexicon.filter((x) => ok(x) && topic.get(x.id) === t) : []
  const near = mates.length >= 3 ? mates : lexicon.filter((x) => ok(x) && x.level === w.level)
  return arrange(near.length >= 3 ? near : lexicon.filter(ok), r).slice(0, 3)
}

// слова с тем же первым переводом: на «бабушка» верны и Oma, и Großmutter
const twins = (w: Lexeme) => byFirst.get(key(w)) ?? [w]

// написанное — id слова, если совпало с ним или с другим словом того же первого перевода (Großmutter у карточки Oma —
// верно, экран покажет, какое ждали), или с другим словом курса (leben у карточки wohnen — неверно, разбор скажет «жить —
// это leben»); иначе как написано. Голосом артикль можно сказать: «der Tisch» → Tisch
export function read(w: Lexeme, text: string, how: How): string {
  const said = speaks(how) ? text.trim().replace(/^(der|die|das)\s+/i, '') : text
  const hit = [w, ...twins(w).filter((x) => x.id !== w.id)].find((x) => forms(x).some((f) => same(said, f))) ?? byForm.get(plain(said))
  return hit?.id ?? text.trim()
}

// верно — само слово или слово того же первого перевода (только письмом и голосом: вариантами они вместе не встают)
export const right = (w: Lexeme, a: string) => a === w.id || twins(w).some((x) => x.id === a)

export const words: Exercise<string, Lexeme> = {
  id: 'words',
  title: 'Слова',
  entry: true,
  pos: 'base',
  fits,
  check: right,
  key: (a) => a,
  hows: ['intro', 'word', 'ru', 'listen', 'ipa', 'ru+write', 'ru+speak'],
  text: { forms: (w) => forms(w).slice(0, 1), read: (w, text, _q, how) => read(w, text, how) },
  field: 'ru',
  // порядок новых глаголов — полосами частотности и по классу (бывший порядок спряжения, docs/ex-conj.md)
  order: (w) => (w.pos === 'verb' ? verbOrder(w) : 0),
  mix: true,
  use,
}
