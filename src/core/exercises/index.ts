// Реестр упражнений ядра (docs/app.md, «Упражнение»). Экраны — ui/exercises/index.ts.
import type { How, Noun, Word } from '../types.ts'
import { gender } from './gender.ts'
import { plural } from './plural.ts'

// W — часть речи упражнения: fits берёт любое слово и сужает его до W (род и множественное — Noun)
export type Exercise<A = never, W extends Word = Noun> = {
  id: string
  title: string
  after?: string
  fits(w: Word): w is W
  check(w: W, a: A): boolean
  key(a: A): string
  // подачи (docs/app.md, «Подача»), первая — основная
  hows: How[]
  // поле слова, о котором спрашиваем: по нему подсказка правила и фраза для пропуска
  field: string
}

// реестру тип ответа и часть речи не важны: их знают модуль и экран упражнения (род — Noun, спряжение — Verb)
export type AnyExercise = Exercise<any, Word>

export const EXERCISES: AnyExercise[] = [gender, plural]

export function exercise(id: string): AnyExercise | undefined {
  return EXERCISES.find((e) => e.id === id)
}
