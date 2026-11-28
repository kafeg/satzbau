// Реестр экранов упражнений: id из core/exercises/index.ts → данные для общих частей экрана (ui/answer,
// docs/app.md, «Экран ответа»). Как выглядит урок, решают общие части и подача, а не упражнение.
import type { ReactNode } from 'react'
import type { Noun } from '../../core/types.ts'
import type { Tone } from '../answer/Art.tsx'
import type { Place } from '../answer/Board.tsx'
import type { Option } from '../answer/Choices.tsx'
import type { RuleView } from '../answer/Rule.tsx'
import { gender } from './Gender.tsx'
import { plural } from './Plural.tsx'

// заметка в карточке объяснения, простыми словами — первой строкой, над правилом: answer — про ответ
// человека («окончание угадал…»), form — как образована форма («без окончания, только умлаут a → ä»)
export type Note = { text: string; kind: 'answer' | 'form' }

// разбор слова: формы, заметка, как показать правило (null — не показывать: правило судит о другой
// форме, чем показана), число для примера, цвет слова в примере
export type Facts = { forms: ReactNode; note?: Note; rule: RuleView | null; number: 'sg' | 'pl'; mark: string }

export type View<A = never> = {
  // варианты ответа по порядку клавиш 1…N
  options(w: Noun): (Option & { a: A })[]
  // что в строке над словом: у рода — артикль после ответа (тот, что выбран, если он тоже верен), у множественного — сразу
  art(w: Noun, given: A | null): Tone | null
  // строка вопроса под словом: «die …?»; null — нет
  ask(w: Noun): string | null
  // подача «во фразе», если она есть у упражнения: цвет ответа в пропуске после ответа; cue — какое слово
  // спрашиваем, под фразой («der Hund»), если его не видно во фразе
  phrase?: { fill(w: Noun, given: A): Tone; cue(w: Noun): string | null }
  // раскладка, если она есть у упражнения: заголовок, где ответ относительно строки, строка слова, слово для озвучки
  board?: { title: string; place: Place; row(w: Noun): string; said(w: Noun): string }
  // given — ответ человека или null
  facts(w: Noun, given: A | null): Facts
  // те же формы, что в facts, простым текстом для озвучки: «der Tisch, die Tische»
  said(w: Noun, given: A | null): string
  // слово в итоге урока (перевод под ним дописывает итог)
  summary(w: Noun): ReactNode
}

// тип ответа знает только сам экран
export const VIEWS: Record<string, View<any>> = { gender, plural }

// экран упражнения — по его id; нет экрана — ошибка сразу, а не пустой урок
export function viewOf(id: string): View<any> {
  const v = VIEWS[id]
  if (!v) throw new Error(`нет экрана упражнения ${id}`)
  return v
}
