// Реестр экранов упражнений: id из core/exercises/index.ts → данные для общих частей экрана (ui/answer,
// docs/app.md, «Экран ответа»). Как выглядит урок, решают общие части и подача, а не упражнение.
import type { ReactNode } from 'react'
import type { Word } from '../../core/types.ts'
import type { Tone } from '../answer/Art.tsx'
import type { Place } from '../answer/Board.tsx'
import type { Option } from '../answer/Choices.tsx'
import type { RuleView } from '../answer/Rule.tsx'
import { conj } from './Conj.tsx'
import { gender } from './Gender.tsx'
import { plural } from './Plural.tsx'

// заметка в карточке объяснения, простыми словами — первой строкой, над правилом: answer — про ответ
// человека («окончание угадал…»), form — как образована форма («без окончания, только умлаут a → ä»)
export type Note = { text: string; kind: 'answer' | 'form' }

// разбор слова: формы, заметка, метка над правилом (класс глагола), как показать правило (null — не показывать:
// правило судит о другой форме, чем показана), морфология для примера (признаки токена: Number=Sing; у глагола —
// лицо и время), отделяемая приставка примера, цвет слова в примере
export type Facts = { forms: ReactNode; note?: Note; label?: string; rule: RuleView | null; morph: string[]; part?: string; mark: string }

// q — вопрос показа карточки (Card.q, у спряжения — лицо); у упражнений без него — undefined
export type View<A = never, W extends Word = Word> = {
  // слово в карточке задания, как его учат: «Tisch», «sich freuen»
  title(w: W): string
  // варианты ответа по порядку клавиш 1…N
  options(w: W, q?: string): (Option & { a: A })[]
  // что в строке над словом: у рода — артикль после ответа (тот, что выбран, если он тоже верен), у множественного — сразу
  art(w: W, given: A | null): Tone | null
  // строка вопроса под словом: «die …?», «du …?»; null — нет
  ask(w: W, q?: string): string | null
  // подача «во фразе», если она есть у упражнения: цвет ответа в пропуске после ответа; cue — какое слово
  // спрашиваем, под фразой («der Hund»), если его не видно во фразе
  phrase?: { fill(w: W, given: A): Tone; cue(w: W): string | null }
  // раскладка, если она есть у упражнения: заголовок (null — карточка слова), метка «повтор · 6 слов», где ответ
  // относительно строки, подпись строки и её текст для озвучки — по слову и вопросу строки
  board?: { title: string | null; tag(n: number): string; place: Place; row(w: W, q?: string): string; said(w: W, q?: string): string }
  // got и q — ответы и вопрос разбора карточки из lesson.results (у «все лица» — неверные строки и первое неверное лицо,
  // а если все верны — все и первое)
  facts(w: W, got: A[], q?: string): Facts
  // те же формы, что в facts, простым текстом для озвучки: «der Tisch, die Tische», «du fährst»
  said(w: W, given: A | null): string
  // слово в итоге урока (перевод под ним дописывает итог)
  summary(w: W): ReactNode
}

// тип ответа и часть речи знает только сам экран
export const VIEWS: Record<string, View<any, any>> = { gender, plural, conj }

// экран упражнения — по его id; нет экрана — ошибка сразу, а не пустой урок
export function viewOf(id: string): View<any, any> {
  const v = VIEWS[id]
  if (!v) throw new Error(`нет экрана упражнения ${id}`)
  return v
}
