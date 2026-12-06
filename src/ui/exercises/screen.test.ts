// Пара «упражнение + экран» сверена типами (ui/answer/view.ts, screen): чужой экран — ошибка tsc (npm run check), а не
// TypeError в уроке. Неиспользованный @ts-expect-error — тоже ошибка tsc: строка ниже должна не компилироваться.
import { expect, test } from 'vitest'
import { gender as genderEx } from '../../core/exercises/gender.ts'
import { plural as pluralEx } from '../../core/exercises/plural.ts'
import { words as wordsEx } from '../../core/exercises/words.ts'
import type { Noun } from '../../core/types.ts'
import { type View, screen } from '../answer/view.ts'
import { conj } from './Conj.tsx'
import { gender } from './Gender.tsx'
import { words } from './Words.tsx'

test('экран другого упражнения в паре — ошибка tsc', () => {
  // @ts-expect-error -- экран спряжения у рода: check рода получил бы ответ о лице и форме
  screen(genderEx, conj.view)
  // @ts-expect-error -- экран рода у множественного: элемент тот же (Noun), ответ другой
  screen(pluralEx, gender.view)
  // экран существительного у «Слов» (Lexeme): совместим по методам, но получил бы глагол — пара требует равных типов
  const nounOnly: View<string, Noun> = words.view
  // @ts-expect-error -- элемент экрана уже, чем у упражнения
  screen(wordsEx, nounOnly)
  expect(screen(genderEx, gender.view).view).toBe(gender.view)
})
