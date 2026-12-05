// Реестр упражнений ядра (docs/app.md, «Упражнение»): только собирает; контракт — exercise.ts. Экраны — ui/exercises/index.ts.
import { adj } from './adj.ts'
import { alphabet } from './alphabet.ts'
import { cases } from './case.ts'
import type { AnyExercise } from './exercise.ts'
import { conj } from './conj.ts'
import { gender } from './gender.ts'
import { imp } from './imp.ts'
import { neg } from './neg.ts'
import { perf } from './perf.ts'
import { plural } from './plural.ts'
import { words } from './words.ts'

// первыми — входы «Алфавит» и «Слова» (так и в учебнике: сначала буквы): раздел «Основы» на главной первый; «Фразы» — последний
export const EXERCISES: AnyExercise[] = [alphabet, words, gender, plural, conj, imp, perf, neg, cases, adj]
