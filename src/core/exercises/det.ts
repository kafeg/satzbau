// Упражнение «ein, mein, dieser» (docs/ex-det.md): клетки правила cells/det.yaml — тип артикль-слова (ein-слово или
// der-слово); пропуск — слово перед существительным в Nominativ, кнопки — его формы по роду (Frame.buttons).
import { cellExercise } from '../cell.ts'

export const det = cellExercise('det', 'ein, mein, dieser', 'det')
