// Реестр упражнений ядра (docs/app.md, «Упражнение»). Экраны — ui/exercises/index.ts.
import type { Last } from '../srs.ts'
import type { How, Noun, Word } from '../types.ts'
import { conj } from './conj.ts'
import { gender } from './gender.ts'
import { plural } from './plural.ts'

// W — часть речи упражнения: fits берёт любое слово и сужает его до W (род и множественное — Noun, спряжение — Verb)
export type Exercise<A = never, W extends Word = Noun> = {
  id: string
  title: string
  after?: string
  // часть речи: раздел главной
  pos: W['pos']
  fits(w: Word): w is W
  check(w: W, a: A): boolean
  key(a: A): string
  // подачи (docs/app.md, «Подача»), первая — основная
  hows: How[]
  // поле слова, о котором спрашиваем: по нему подсказка правила и фраза для пропуска (с вопросом показа — pres:2s)
  field: string
  // вопрос показа (Card.q; у спряжения — лицо): last — последний ответ карточки, r ∈ [0, 1) — случайность,
  // only — выбирать среди этих (у «во фразе» — где есть фраза); после ошибки — тот же вопрос, даже вне only
  ask?(w: W, last: Last | undefined, r: number, only?: string[]): string
  // все вопросы одной карточки: раскладка из одной карточки (у спряжения — «все лица»)
  asks?(w: W): string[]
  // порядок новых внутри уровня: меньше — раньше, при равных — порядок пула
  order?(w: W): number
}

// реестру тип ответа и часть речи не важны: их знают модуль и экран упражнения (род — Noun, спряжение — Verb)
export type AnyExercise = Exercise<any, Word>

export const EXERCISES: AnyExercise[] = [gender, plural, conj]

export function exercise(id: string): AnyExercise | undefined {
  return EXERCISES.find((e) => e.id === id)
}
