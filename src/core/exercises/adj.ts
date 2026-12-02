// Упражнение «Окончания прилагательных» (docs/ex-adj.md): клетки правила cells/adj.yaml — склонение; пропуск —
// окончание, кнопки — -e, -en, -er, -es, верное — у каждой фразы своё (Frame.right).
import { cellExercise } from '../cell.ts'

export const ENDINGS = ['e', 'en', 'er', 'es'] as const

export const adj = cellExercise('adj', 'Окончания прилагательных', 'adj')
