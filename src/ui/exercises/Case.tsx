// Экран «Nominativ или Akkusativ» (docs/ex-case.md): кнопки — две формы слова из пропуска, слева Nominativ.
import { cases as ex } from '../../core/exercises/case.ts'
import { cellView } from '../answer/Cell.tsx'
import { screen } from '../answer/view.ts'

export const cases = screen(ex, cellView())
