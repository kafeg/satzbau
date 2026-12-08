// Реестр упражнений ядра (docs/app.md, «Упражнение»): только собирает; контракт — exercise.ts. Экраны — ui/exercises/index.ts.
import { adj } from './adj.ts'
import { alphabet } from './alphabet.ts'
import { cases } from './case.ts'
import type { AnyExercise } from './exercise.ts'
import { conj } from './conj.ts'
import { det } from './det.ts'
import { gender } from './gender.ts'
import { imp } from './imp.ts'
import { neg } from './neg.ts'
import { num } from './num.ts'
import { perf } from './perf.ts'
import { phrasebook } from './phrasebook.ts'
import { plural } from './plural.ts'
import { pret } from './pret.ts'
import { sondern } from './sondern.ts'
import { time } from './time.ts'
import { words } from './words.ts'

// первыми — входы «Алфавит», «Слова», «Готовые фразы» и «Числа» (так и в учебнике: сначала буквы, потом слова и числа): раздел «Основы» на главной первый; «Фразы» — последний
export const EXERCISES: AnyExercise[] = [alphabet, words, phrasebook, num, gender, plural, conj, imp, perf, pret, neg, cases, det, time, sondern, adj]
