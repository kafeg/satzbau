// Экран «nicht или kein» (docs/ex-neg.md): кнопки — nicht и kein; в разборе — форма kein из фразы (keinen).
import { ANSWERS, neg as ex } from '../../core/exercises/neg.ts'
import { cellView } from '../answer/Cell.tsx'
import { screen } from '../answer/view.ts'

export const neg = screen(ex, cellView({ buttons: () => ANSWERS, form: true }))
