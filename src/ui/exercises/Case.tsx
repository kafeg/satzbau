// Экран «Nominativ или Akkusativ» (docs/ex-case.md): кнопки — две формы слова из пропуска, слева Nominativ.
import { cellView } from '../answer/Cell.tsx'

export const cases = cellView({ buttons: (_, f) => f?.pair ?? [] })
