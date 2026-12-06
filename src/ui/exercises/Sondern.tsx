// Экран «aber или sondern» (docs/ex-sondern.md): кнопки — aber, sondern; в разборе — отрицание перед пропуском или его нет.
import { sondern as ex } from '../../core/exercises/sondern.ts'
import { cellView } from '../answer/Cell.tsx'
import { screen } from '../answer/view.ts'

export const sondern = screen(ex, cellView())
