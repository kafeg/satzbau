// Экран «ein, mein, dieser» (docs/ex-det.md): кнопки — формы слова из пропуска по роду (mein, meine; dieser, diese, dieses).
import { det as ex } from '../../core/exercises/det.ts'
import { cellView } from '../answer/Cell.tsx'
import { screen } from '../answer/view.ts'

export const det = screen(ex, cellView())
