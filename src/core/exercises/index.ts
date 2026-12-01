// Реестр упражнений ядра (docs/app.md, «Упражнение»): только собирает; контракт — exercise.ts. Экраны — ui/exercises/index.ts.
import type { AnyExercise } from './exercise.ts'
import { conj } from './conj.ts'
import { gender } from './gender.ts'
import { plural } from './plural.ts'
import { words } from './words.ts'

// первым — вход «Слова»: раздел «Основы» на главной первый
export const EXERCISES: AnyExercise[] = [words, gender, plural, conj]
