// Реестр экранов упражнений: id из core/exercises/index.ts → данные для общих частей экрана (ui/answer,
// docs/app.md, «Экран ответа»); контракт — ui/answer/view.ts. Как выглядит урок, решают общие части и подача.
import type { View } from '../answer/view.ts'
import { conj } from './Conj.tsx'
import { gender } from './Gender.tsx'
import { plural } from './Plural.tsx'

// тип ответа и часть речи знает только сам экран
export const VIEWS: Record<string, View<any, any>> = { gender, plural, conj }

// экран упражнения — по его id; нет экрана — ошибка сразу, а не пустой урок
export function viewOf(id: string): View<any, any> {
  const v = VIEWS[id]
  if (!v) throw new Error(`нет экрана упражнения ${id}`)
  return v
}
