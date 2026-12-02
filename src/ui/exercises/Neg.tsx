// Экран «nicht или kein» (docs/ex-neg.md): кнопки — nicht и kein; в разборе — форма kein из фразы (keinen).
import { ANSWERS } from '../../core/exercises/neg.ts'
import { cellView } from '../answer/Cell.tsx'

export const neg = cellView({ buttons: () => ANSWERS, form: true })
