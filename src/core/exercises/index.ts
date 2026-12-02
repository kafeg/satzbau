// Реестр упражнений ядра (docs/app.md, «Упражнение»): только собирает; контракт — exercise.ts. Экраны — ui/exercises/index.ts.
import { alphabet } from './alphabet.ts'
import type { AnyExercise } from './exercise.ts'
import { conj } from './conj.ts'
import { gender } from './gender.ts'
import { neg } from './neg.ts'
import { plural } from './plural.ts'
import { words } from './words.ts'

// первыми — входы «Слова» и «Алфавит»: раздел «Основы» на главной первый; «Фразы» — последний
export const EXERCISES: AnyExercise[] = [words, alphabet, gender, plural, conj, neg]
