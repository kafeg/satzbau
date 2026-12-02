// Экран «Окончания прилагательных» (docs/ex-adj.md): кнопки — окончания -e, -en, -er, -es в этом порядке.
import { ENDINGS } from '../../core/exercises/adj.ts'
import { cellView } from '../answer/Cell.tsx'

export const adj = cellView({ buttons: () => ENDINGS, label: (x) => `-${x}` })
