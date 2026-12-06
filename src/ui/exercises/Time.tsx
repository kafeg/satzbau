// Экран «am, um, im» (docs/ex-time.md): кнопки — am, um, im; в разборе — вид слова времени и предлог.
import { time as ex } from '../../core/exercises/time.ts'
import { cellView } from '../answer/Cell.tsx'
import { screen } from '../answer/view.ts'

export const time = screen(ex, cellView())
