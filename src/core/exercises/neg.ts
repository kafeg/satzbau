// Упражнение «nicht или kein» (docs/ex-neg.md): клетки правила cells/neg.yaml, кнопки — nicht и kein.
import { cellExercise } from '../cell.ts'

export const ANSWERS = ['nicht', 'kein'] as const

export const neg = cellExercise('neg', 'nicht или kein', 'neg')
