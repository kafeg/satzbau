// Реестр упражнений ядра (docs/app.md, «Упражнение»): только собирает; контракт — exercise.ts. Экраны — ui/exercises/index.ts.
import type { AnyExercise } from './exercise.ts'
import { conj } from './conj.ts'
import { gender } from './gender.ts'
import { plural } from './plural.ts'

export const EXERCISES: AnyExercise[] = [gender, plural, conj]

export function exercise(id: string): AnyExercise | undefined {
  return EXERCISES.find((e) => e.id === id)
}
