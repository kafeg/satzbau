// Экран «Окончания прилагательных» (docs/ex-adj.md): кнопки — окончания -e, -en, -er, -es в этом порядке.
import { ENDINGS, adj as ex } from '../../core/exercises/adj.ts'
import { cellView } from '../answer/Cell.tsx'
import { screen } from '../answer/view.ts'

export const adj = screen(ex, cellView({ buttons: () => ENDINGS, label: (x) => `-${x}` }))
