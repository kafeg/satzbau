// Упражнение «am, um, im» (docs/ex-time.md): клетки правила cells/time.yaml — вид слова времени (день недели, часть
// суток, дата — am; время на часах — um; месяц, время года — im); пропуск — предлог перед ним, кнопки — все три.
import { cellExercise } from '../cell.ts'

export const time = cellExercise('time', 'am, um, im', 'time')
