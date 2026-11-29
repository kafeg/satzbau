// Контракт упражнения ядра (docs/app.md, «Упражнение»): его реализуют модули рядом, собирает реестр index.ts.
import type { Last } from '../srs.ts'
import type { How, Noun, Word } from '../types.ts'

// W — часть речи упражнения: fits берёт любое слово и сужает его до W (род и множественное — Noun, спряжение — Verb)
export type Exercise<A = never, W extends Word = Noun> = {
  id: string
  title: string
  after?: string
  // часть речи: раздел главной
  pos: W['pos']
  fits(w: Word): w is W
  check(w: W, a: A): boolean
  key(a: A): string
  // подачи (docs/app.md, «Подача»), первая — основная
  hows: How[]
  // поле слова, о котором спрашиваем: по нему подсказка правила и фраза для пропуска (с вопросом показа — pres:2s)
  field: string
  // вопрос показа (Card.q; у спряжения — лицо): last — последний ответ карточки, r ∈ [0, 1) — случайность,
  // only — выбирать среди этих (у «во фразе» — где есть фраза); после ошибки — тот же вопрос, даже вне only
  ask?(w: W, last: Last | undefined, r: number, only?: string[]): string
  // все вопросы одной карточки: раскладка из одной карточки (у спряжения — «все лица»)
  asks?(w: W): string[]
  // порядок новых внутри уровня: меньше — раньше, при равных — порядок пула
  order?(w: W): number
}

// реестру тип ответа и часть речи не важны: их знают модуль и экран упражнения (род — Noun, спряжение — Verb)
// unknown, а не any: методы контракта записаны сокращённо (бивариантно), и упражнение любого ответа кладётся сюда
export type AnyExercise = Exercise<unknown, Word>
