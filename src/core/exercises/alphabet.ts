// Упражнение «Алфавит» (docs/ex-alphabet.md): свой вход — знакомство с буквой или сочетанием, потом на слух.
// Вопрос показа (Card.q) — id слова записи («какие буквы?»: слово звучит, на экране с пропуском) или name («какая
// буква?»: звучит название). Ответ — «вопрос|буквы»: по нему после ошибки тот же вопрос.
import type { Last } from '../srs.ts'
import type { Letter, Word } from '../types.ts'
import type { Exercise } from './exercise.ts'

export const NAME = 'name'
// в знакомстве — первые слова записи; первый вопрос после него — одно из них
export const SHOWN = 3
// доля «какая буква?» в повторах у буквы с названием и звуком
const NAMES = 1 / 3

export const answerOf = (q: string, glyph: string) => `${q}|${glyph}`
export const glyphOf = (a: string) => a.slice(a.lastIndexOf('|') + 1)
const askedOf = (a: string) => (a.includes('|') ? a.slice(0, a.lastIndexOf('|')) : null)

// все записи — заметке разбора: чем звучат нажатые буквы, если это тоже запись (s перед гласной ≈ з)
const byLemma = new Map<string, Letter>()
export const letterOf = (lemma: string): Letter | undefined => byLemma.get(lemma)

export function ask(w: Letter, last: Last | undefined, r: number): string {
  const ids = w.words.map((s) => s.id)
  const again = last && !last.ok ? askedOf(last.given) : null
  if (again && (ids.includes(again) || (again === NAME && w.name))) return again
  if (ids.length === 0) return NAME
  const pick = (xs: string[], x: number) => xs[Math.min(xs.length - 1, Math.floor(x * xs.length))]!
  if (!last) return pick(ids.slice(0, SHOWN), r)
  if (w.name && r < NAMES) return NAME
  return pick(ids, w.name ? (r - NAMES) / (1 - NAMES) : r)
}

export const alphabet: Exercise<string, Letter> = {
  id: 'alphabet',
  title: 'Алфавит',
  entry: true,
  pos: 'base',
  fits: (w: Word): w is Letter => w.pos === 'letter',
  check: (w, a) => glyphOf(a).toLowerCase() === w.lemma,
  key: (a) => a,
  hows: ['intro', 'listen'],
  field: 'letter',
  ask,
  order: (w) => w.n,
  mix: true,
  use: (all) => {
    byLemma.clear()
    for (const w of all) if (w.pos === 'letter') byLemma.set(w.lemma, w)
  },
}
