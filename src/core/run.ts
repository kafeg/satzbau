// Ход урока: шаг — одна или несколько карточек (docs/app.md, «Подача»). Ошибочная карточка с первого
// раза возвращается в конец урока одна, основной подачей с вопросом, один раз; так же — после знакомства.
import { quiz } from './exercises/exercise.ts'
import type { Card, Step } from './lesson.ts'
import { type How, askOf, writeOf } from './types.ts'

export type Lesson = { steps: Step[]; i: number; wrong: Card[] }

export function start(steps: Step[]): Lesson {
  return { steps, i: 0, wrong: [] }
}

export function current(l: Lesson): Step | undefined {
  return l.steps[l.i]
}

// oks — по карточке шага, в том же порядке; qs — вопрос повтора ошибки (у раскладки «все лица» — неверное лицо)
export function answer(l: Lesson, oks: boolean[], qs: (string | undefined)[] = []): Lesson {
  const step = current(l)
  if (!step || step.retry) return l
  const wrong = step.cards.map((c, k) => (qs[k] === undefined ? c : { ...c, q: qs[k] })).filter((_, k) => !oks[k])
  if (wrong.length === 0) return l
  // повтор ошибки — с другим порядком вариантов: место верной кнопки с первого показа не подсказывает
  const back = wrong.map((card): Step => ({ how: card.ex.again?.(step.how) ?? quiz(card.ex), cards: [card], retry: true, ...(step.mix === undefined ? {} : { mix: (step.mix * 7 + 0.5) % 1 }) }))
  // знакомство — не ошибка: в итоге его нет среди ошибок
  return { ...l, steps: [...l.steps, ...back], wrong: met(step) ? l.wrong : [...l.wrong, ...wrong] }
}

// голосовую карточку — письмом («ответить письмом»): та же карточка, подача текущего шага меняется до ответа
export function swap(l: Lesson): Lesson {
  const s = current(l)
  if (!s) return l
  const how: How = writeOf(s.how)
  return how === s.how ? l : { ...l, steps: l.steps.map((x, i) => (i === l.i ? { ...x, how } : x)) }
}

export function next(l: Lesson): Lesson {
  return { ...l, i: l.i + 1 }
}

export function done(l: Lesson): boolean {
  return l.i >= l.steps.length
}

const met = (s: Step) => askOf(s.how) === 'intro'

// карточки урока без повторов ошибок
export function cards(l: Lesson): Card[] {
  return l.steps.filter((s) => !s.retry).flatMap((s) => s.cards)
}

// новые слова урока — знакомства
export function fresh(l: Lesson): Card[] {
  return l.steps.filter(met).flatMap((s) => s.cards)
}

// карточки с вопросом: итог «N из M с первого раза» — без знакомств
export function asked(l: Lesson): Card[] {
  return l.steps.filter((s) => !s.retry && !met(s)).flatMap((s) => s.cards)
}

export function firstTry(l: Lesson): number {
  return asked(l).length - l.wrong.length
}

// Счётчик урока — по карточкам, как настройка «Карточек в уроке» и итог (docs/app.md, «Подача»): from–to — карточки
// шага (у раскладки из шести слов — шесть), total — карточек в уроке; потом повторы ошибок по одной. share — полоса
export type Count = { from: number; to: number; total: number; retry: boolean; share: number }
export function count(l: Lesson): Count {
  const size = (ss: Step[]) => ss.reduce((n, s) => n + s.cards.length, 0)
  const base = l.steps.filter((s) => !s.retry).length
  const share = size(l.steps.slice(0, l.i)) / Math.max(1, size(l.steps))
  if (l.i >= base) return { from: l.i - base + 1, to: l.i - base + 1, total: l.steps.length - base, retry: true, share }
  const before = size(l.steps.slice(0, l.i))
  return { from: before + 1, to: before + (l.steps[l.i]?.cards.length ?? 1), total: cards(l).length, retry: false, share }
}
