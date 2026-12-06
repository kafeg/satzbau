// Упражнение «Числа» (docs/ex-num.md): свой вход — ступень правила сложения (0–12, 13–19, десятки, 21–99, сотни),
// потом число цифрами → слово кнопками и письмом, на слух → цифры. Вопрос показа (Card.q) — число; ответ — «число|ответ»:
// цифры (на слух) или слово (кнопками и письмом)
import { plain, same } from '../text.ts'
import type { Last } from '../srs.ts'
import { type How, type Num, type Word, texted } from '../types.ts'
import type { Exercise } from './exercise.ts'

export const answerOf = (q: string, given: string) => `${q}|${given}`
export const givenOf = (a: string) => a.slice(a.indexOf('|') + 1)
const askedOf = (a: string) => (a.includes('|') ? a.slice(0, a.indexOf('|')) : null)
const digits = (s: string) => /^\d+$/.test(s.trim())

// написания всех чисел базы (Exercise.use): варианты ответа — и числа других ступеней (16 и 60)
const byValue = new Map<number, string[]>()
const byForm = new Map<string, number>()
export const formsOf = (n: number): string[] => byValue.get(n) ?? []
export const wordOf = (n: number): string => formsOf(n)[0] ?? String(n)
// какое число написано или нажато: цифры — как есть, слово — по написаниям базы
export const valueOf = (g: string): number | undefined => (digits(g) ? Number(g) : byForm.get(g.trim().toLowerCase()))

// три числа, которые легко спутать с n: 16 и 60, 47 и 74, сотней больше и меньше, соседние десятки и единицы
export function near(n: number): number[] {
  const h = Math.floor(n / 100)
  const t = Math.floor(n / 10) % 10
  const u = n % 10
  const c: number[] = []
  if (n > 12 && n < 20) c.push(u * 10)
  if (n >= 20 && n < 100 && u === 0) c.push(10 + t)
  if (t > 0 && u > 0 && t !== u) c.push(h * 100 + u * 10 + t)
  if (n >= 100) c.push(n + 100, n - 100)
  c.push(n + 10, n - 10, n + 1, n - 1, n + 2, n - 2, n + 3)
  return [...new Set(c)].filter((x) => x !== n && byValue.has(x)).slice(0, 3)
}

const values = (w: Num) => w.words.map(([n]) => n)

export function ask(w: Num, last: Last | undefined, r: number): string {
  const again = last && !last.ok ? askedOf(last.given) : null
  if (again !== null && values(w).includes(Number(again))) return again
  const xs = last ? values(w) : w.shown
  return String(xs[Math.min(xs.length - 1, Math.floor(r * xs.length))])
}

// цифры верны только на слух (кнопки — цифры); кнопками-словами и письмом — любое верное написание числа
export function check(_w: Num, a: string, how: How): boolean {
  const q = askedOf(a)
  const g = givenOf(a)
  if (q === null) return false
  return digits(g) ? !texted(how) && Number(g) === Number(q) : formsOf(Number(q)).some((f) => same(f, g))
}

export const num: Exercise<string, Num> = {
  id: 'num',
  title: 'Числа',
  entry: true,
  pos: 'base',
  fits: (w: Word): w is Num => w.pos === 'num',
  check,
  // письмом: fuenf — то же, что fünf (разбор покажет написанное, а не «ждали fünf»)
  key: plain,
  hows: ['intro', 'word', 'listen', 'word+write'],
  text: { forms: (_w, q) => formsOf(Number(q)), read: (_w, text, q) => answerOf(q ?? '', text.trim()) },
  field: 'num',
  ask,
  order: (w) => w.n,
  mix: true,
  use: (all) => {
    byValue.clear()
    byForm.clear()
    for (const w of all)
      if (w.pos === 'num')
        for (const [n, fs] of w.words) {
          byValue.set(n, fs)
          for (const f of fs) byForm.set(f, n)
        }
  },
}
