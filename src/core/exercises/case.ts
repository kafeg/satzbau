// Упражнение «Nominativ или Akkusativ» (docs/ex-case.md): клетки правила cells/case.yaml, кнопки — две формы слова из
// пропуска (der или den, ich или mich), слева всегда Nominativ.
import { cellExercise } from '../cell.ts'

export const cases = cellExercise('case', 'Nominativ или Akkusativ', 'case')
