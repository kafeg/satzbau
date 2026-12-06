// Контракт экрана упражнения для общих частей (docs/app.md, «Экран ответа»): что общим частям нужно от упражнения.
// Реализуют ui/exercises/<Id>.tsx парой с упражнением ядра (screen), собирает реестр ui/exercises/index.ts; общие части
// знают только этот файл.
import type { ReactNode } from 'react'
import type { Exercise } from '../../core/exercises/exercise.ts'
import type { Cloze, How, Word } from '../../core/types.ts'
import type { Tone } from './Art.tsx'
import type { Place } from './Board.tsx'
import type { Option } from './Choices.tsx'
import type { RuleView } from './Rule.tsx'

// заметка в карточке объяснения, простыми словами — первой строкой, над правилом: answer — про ответ
// человека («окончание угадал…»), form — как образована форма («без окончания, только умлаут a → ä»)
export type Note = { text: string; kind: 'answer' | 'form' }

// разбор слова: формы, заметка, метка над правилом (класс глагола), как показать правило (null — не показывать:
// правило судит о другой форме, чем показана), поле примера (data.example: sg, pl, pres:2s), цвет слова в примере;
// last — формы последними, тише: у спряжения таблица лиц — справка, ответ уже в заметке (у рода и множественного
// формы — одна строка, это и есть ответ: первыми)
// more — ещё правила под основным: поле подсказки (data.hint) и как его показать (у Perfekt: aux, Partizip II, ge)
export type Facts = {
  forms: ReactNode
  note?: Note
  label?: string
  rule: RuleView | null
  more?: { field: string; rule: RuleView }[]
  example: string
  mark: string
  last?: boolean
}

// q — вопрос показа карточки (Card.q, у спряжения — лицо); у упражнений без него — undefined
export type View<A = never, W extends Word = Word> = {
  // слово в карточке задания, как его учат: «Tisch», «sich freuen»
  title(w: W): string
  // варианты ответа по порядку клавиш 1…N; how — подача (у «Слов» вопрос переводом — варианты немецкие), mix — выбор
  // этого показа (Step.mix: у «Слов» — какие другие слова в вариантах), phrase — фраза задания (у Perfekt кнопки —
  // форма из пропуска: sind / haben)
  options(w: W, q?: string, how?: How, mix?: number, phrase?: Cloze | null): (Option & { a: A })[]
  // строка под словом в вопросе; нет — перевод слова (у «Слов» перевод и есть ответ: null)
  gloss?(w: W): string | null
  // что в строке над словом: у рода — артикль после ответа (тот, что выбран, если он тоже верен), у множественного — сразу
  art(w: W, given: A | null): Tone | null
  // строка вопроса под словом: «die …?», «du …?», у Imperativ — с пропуском («du: ___ auf!»), после ответа (given) в нём
  // ответ; null — нет. how — подача: у Perfekt кнопками «er ___ gemacht.», письмом «er ___ ___.»
  ask(w: W, q?: string, given?: A | null, how?: How): ReactNode
  // подача «во фразе», если она есть у упражнения: цвет ответа в пропуске после ответа; cue — какое слово
  // спрашиваем, под фразой («der Hund»), если его не видно во фразе; who — строка над фразой, если по фразе не видно
  // вопроса показа (у Imperativ — кому: du, ihr)
  phrase?: { fill(w: W, given: A): Tone; cue(w: W): string | null; who?(w: W, q?: string): string | null }
  // раскладка, если она есть у упражнения: заголовок (null — карточка слова), метка «повтор · 6 слов», где ответ
  // относительно строки, подпись строки, мелкая строка под ней (перевод: омонимы Band, See, Leiter) и текст для озвучки
  board?: { title: string | null; tag(n: number): string; place: Place; row(w: W, q?: string): string; sub(w: W): string | null; said(w: W, q?: string): string }
  // got и q — ответы и вопрос разбора карточки из lesson.results (у «все лица» — неверные строки и первое неверное лицо,
  // а если все верны — все и первое)
  // how — подача: во фразе верен только ответ о форме из пропуска (Exercise.check); phrase — фраза задания на экране
  facts(w: W, got: A[], q: string | undefined, how: How, phrase?: Cloze | null): Facts
  // те же формы, что в facts, простым текстом для озвучки: «der Tisch, die Tische», «du fährst»
  said(w: W, given: A | null, q?: string): string
  // подсказка в пустом поле ответа письмом (нет — «напиши по-немецки»): у «Слов» — что артикль не пишем
  hint?(w: W): string
  // своя карточка задания вместо общей (у алфавита: буквы крупно, слово с пропуском); given — ответ, null — ещё нет
  prompt?(w: W, q: string | undefined, how: How, given: A | null): ReactNode
  // знакомство: что в панели вместо примера (у алфавита — слова со звуком) и метка («новая буква»; нет — «новое слово»)
  meet?: { panel(w: W): ReactNode; tag(w: W): string }
  // слово в итоге урока и в знакомстве (перевод под ним дописывает итог); q — вопрос ошибки (у спряжения — лицо: «du fährst»)
  summary(w: W, q?: string): ReactNode
}

// реестру тип ответа и часть речи не важны: их связала пара (screen); методы контракта бивариантны, как у AnyExercise
export type AnyView = View<unknown, Word>

// пара «упражнение + его экран» — единственная связь ядра и экрана (реестр ui/exercises/index.ts)
export type Screen<A, W extends Word> = { ex: Exercise<A, W>; view: View<A, W> }
export type AnyScreen = Screen<unknown, Word>

// типы равны, а не только совместимы: экран Noun у упражнения на Lexeme получил бы глагол
type Same<X, Y> = (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? true : false
type Paired<A, W extends Word, V> = V extends View<infer B, infer X> ? (Same<[A, W], [B, X]> extends true ? V : { 'экран другого упражнения': [B, X] }) : never

// тип ответа и элемента у экрана — те же, что у упражнения, иначе ошибка tsc: экран рода у спряжения дал бы check ответ о роде
export const screen = <A, W extends Word, V extends View<A, W>>(ex: Exercise<A, W>, view: V & Paired<A, W, V>): Screen<A, W> => ({ ex, view })
