// Упражнение «nicht или kein» (docs/ex-neg.md): элемент — клетка правила, свой вход — знакомство с клеткой, потом
// фраза с пропуском и две кнопки. Вопрос показа (Card.q) — id фразы клетки; ответ — «фраза|nicht»: по нему после
// ошибки та же фраза. Фразы — только из слов, прошедших вход (Exercise.ready).
import type { Last } from '../srs.ts'
import type { Cell, Word } from '../types.ts'
import type { Exercise } from './exercise.ts'

// фраз клетки на знакомстве; клетка появляется, когда фраз из пройденных слов не меньше
export const SHOWN = 3
export const READY = 3
export const ANSWERS = ['nicht', 'kein'] as const

export const answerOf = (q: string, x: string) => `${q}|${x}`
export const pickedOf = (a: string) => a.slice(a.lastIndexOf('|') + 1)
const askedOf = (a: string) => (a.includes('|') ? a.slice(0, a.lastIndexOf('|')) : null)

export const frameOf = (w: Cell, q: string | undefined) => w.frames.find((f) => f.id === q)

// фраза показа: после ошибки — та же; иначе — случайная из можно (only), не с знакомства и не прошлая, если есть другие
export function ask(w: Cell, last: Last | undefined, r: number, only?: string[]): string {
  const again = last && !last.ok ? askedOf(last.given) : null
  if (again && frameOf(w, again)) return again
  const ids = only && only.length > 0 ? only : w.frames.map((f) => f.id)
  const met = new Set(w.frames.slice(0, SHOWN).map((f) => f.id))
  const prev = last ? askedOf(last.given) : null
  const rest = ids.filter((id) => !met.has(id) && id !== prev)
  const xs = rest.length > 0 ? rest : ids
  return xs[Math.min(xs.length - 1, Math.floor(r * xs.length))]!
}

export const neg: Exercise<string, Cell> = {
  id: 'neg',
  title: 'nicht или kein',
  entry: true,
  pos: 'phrase',
  fits: (w: Word): w is Cell => w.pos === 'cell' && w.rule === 'neg',
  check: (w, a) => pickedOf(a) === w.lemma,
  key: (a) => a,
  hows: ['intro', 'word'],
  field: 'neg',
  ready: (w, known) => {
    const ids = w.frames.filter((f) => f.words.every(known)).map((f) => f.id)
    return ids.length >= READY ? ids : []
  },
  ask,
  order: (w) => w.n,
}
