// Реестр экранов упражнений: пары «упражнение ядра + данные для общих частей экрана» (ui/answer, docs/app.md,
// «Экран ответа»); контракт и пара — ui/answer/view.ts. Как выглядит урок, решают общие части и подача.
import type { AnyExercise } from '../../core/exercises/exercise.ts'
import type { AnyScreen, AnyView } from '../answer/view.ts'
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
import { phrasebook } from './Phrasebook.tsx'
import { plural } from './Plural.tsx'
import { pret } from './Pret.tsx'
import { sondern } from './Sondern.tsx'
import { time } from './Time.tsx'
import { words } from './Words.tsx'

// тип ответа и часть речи сверила пара (screen): здесь они уже не важны
export const SCREENS: AnyScreen[] = [words, alphabet, phrasebook, num, gender, plural, conj, imp, perf, pret, neg, cases, det, time, sondern, adj]
const VIEWS = new Map<AnyExercise, AnyView>(SCREENS.map((s) => [s.ex, s.view]))

// экран упражнения — то, с которым оно в паре (по самому упражнению, а не по строке id); нет — ошибка сразу, а не пустой урок
export function viewOf(ex: AnyExercise): AnyView {
  const v = VIEWS.get(ex)
  if (!v) throw new Error(`нет экрана упражнения ${ex.id}`)
  return v
}
