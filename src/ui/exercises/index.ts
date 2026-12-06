// Реестр экранов упражнений: id из core/exercises/index.ts → данные для общих частей экрана (ui/answer,
// docs/app.md, «Экран ответа»); контракт — ui/answer/view.ts. Как выглядит урок, решают общие части и подача.
import type { Word } from '../../core/types.ts'
import type { View } from '../answer/view.ts'
import { adj } from './Adj.tsx'
import { alphabet } from './Alphabet.tsx'
import { cases } from './Case.tsx'
import { conj } from './Conj.tsx'
import { det } from './Det.tsx'
import { gender } from './Gender.tsx'
import { imp } from './Imp.tsx'
import { neg } from './Neg.tsx'
import { num } from './Num.tsx'
import { perf } from './Perf.tsx'
import { plural } from './Plural.tsx'
import { pret } from './Pret.tsx'
import { sondern } from './Sondern.tsx'
import { time } from './Time.tsx'
import { words } from './Words.tsx'

// тип ответа и часть речи знает только сам экран
export const VIEWS: Record<string, View<unknown, Word>> = { words, alphabet, num, gender, plural, conj, imp, perf, pret, neg, case: cases, det, time, sondern, adj }

// экран упражнения — по его id; нет экрана — ошибка сразу, а не пустой урок
export function viewOf(id: string): View<unknown, Word> {
  const v = VIEWS[id]
  if (!v) throw new Error(`нет экрана упражнения ${id}`)
  return v
}
