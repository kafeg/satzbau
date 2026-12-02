// Упражнение на клетки правила (docs/app.md, «Карточка и элемент»): свой вход — знакомство с клеткой, потом фраза с
// пропуском и две кнопки. Вопрос показа (Card.q) — id фразы клетки; ответ — «фраза|кнопка»: по нему после ошибки та же
// фраза. Фразы — только из слов, прошедших вход (Exercise.ready). Так устроены «nicht или kein», «Nominativ или
// Akkusativ» и «Окончания прилагательных».
import type { Last } from './srs.ts'
import type { Cell, Word } from './types.ts'
import type { Exercise } from './exercises/exercise.ts'

// фраз клетки на знакомстве; клетка появляется, когда фраз из пройденных слов не меньше
export const SHOWN = 3
export const READY = 3

export const answerOf = (q: string, x: string) => `${q}|${x}`
export const pickedOf = (a: string) => a.slice(a.lastIndexOf('|') + 1)
const askedOf = (a: string) => (a.includes('|') ? a.slice(0, a.lastIndexOf('|')) : null)

export const frameOf = (w: Cell, q: string | undefined) => w.frames.find((f) => f.id === q)

// верная кнопка фразы: своя у фразы (окончание), у фразы с парой форм — по ответу клетки (nom — первая), иначе —
// ответ клетки (kein)
export function rightOf(w: Cell, q: string | undefined): string {
  const f = frameOf(w, q)
  if (f?.right) return f.right
  return f?.pair ? f.pair[w.answer === 'nom' ? 0 : 1] : w.answer
}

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

// упражнение на клетки одного правила (cells/<rule>.yaml); раздел главной — «Фразы»
export function cellExercise(id: string, title: string, rule: string): Exercise<string, Cell> {
  return {
    id,
    title,
    entry: true,
    pos: 'phrase',
    fits: (w: Word): w is Cell => w.pos === 'cell' && w.rule === rule,
    check: (w, a) => pickedOf(a).toLowerCase() === rightOf(w, askedOf(a) ?? undefined),
    key: (a) => a,
    hows: ['intro', 'word'],
    field: rule,
    ready: (w, known) => {
      const ids = w.frames.filter((f) => f.words.every(known)).map((f) => f.id)
      return ids.length >= READY ? ids : []
    },
    ask,
    order: (w) => w.n,
  }
}
