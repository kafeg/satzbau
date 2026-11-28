// Сборка урока (docs/app.md, «Урок»): сначала пора повторить, потом новые по порядку пула.
import type { AnyExercise } from './exercises/index.ts'
import { type Memory, dueIn, last, learned, reps, seen, startedTodayAll } from './srs.ts'
import { type How, LEVELS, type Word } from './types.ts'

// по умолчанию; ученик меняет их в настройках, ядро получает параметрами
export const SIZE = 10
// новых в день на все упражнения вместе (как «новых карточек в день» у Anki)
export const NEW_PER_DAY = 20
// подачи в повторах кроме основной (основная — всегда)
export const VARY: readonly How[] = ['phrase', 'board']

// q — вопрос показа (у спряжения — лицо, Exercise.ask), у рода и множественного его нет
export type Card = { ex: AnyExercise; word: Word; fresh: boolean; q?: string }
// шаг урока: подача и её карточки — у раскладки из слов (род) их несколько, у остальных одна
export type Step = { how: How; cards: Card[]; retry: boolean }

// поле фразы и подсказки карточки: с вопросом показа — «pres:2s»
export const fieldOf = (c: Card) => (c.q ? `${c.ex.field}:${c.q}` : c.ex.field)
// раскладка собирается, когда в уроке столько повторов упражнения с подачей board
export const BOARD = 6

export type Overview = {
  due: Card[]
  fresh: Card[]
  // сколько новых ещё можно сегодня — на все упражнения вместе
  left: number
  words: { learned: number; learning: number; untouched: number }
}

export function overview(pool: Word[], exs: AnyExercise[], m: Memory, now: number, perDay = NEW_PER_DAY): Overview {
  const due: [number, Card][] = []
  const queues = new Map<AnyExercise, Card[]>(exs.map((ex) => [ex, []]))
  const words = { learned: 0, learning: 0, untouched: 0 }
  for (const word of pool) {
    const mine = exs.filter((ex) => ex.fits(word))
    if (mine.length === 0) continue
    const asked = mine.filter((ex) => seen(m, ex.id, word.id))
    if (asked.length === 0) words.untouched++
    else if (asked.length === mine.length && mine.every((ex) => learned(m, ex.id, word.id))) words.learned++
    else words.learning++
    for (const ex of mine) {
      const d = dueIn(m, ex.id, word.id, now)
      if (d === null) {
        if (!ex.after || seen(m, ex.after, word.id)) queues.get(ex)!.push({ ex, word, fresh: true })
      } else if (d <= 0) due.push([d, { ex, word, fresh: false }])
    }
  }
  due.sort((a, b) => a[0] - b[0])
  // очередь новых у упражнения — порядок пула или свой (Exercise.order) внутри уровня; очереди сливаются по очереди упражнений
  for (const [ex, q] of queues) {
    const lv = (c: Card) => LEVELS.indexOf(c.word.level)
    if (ex.order) q.sort((a, b) => lv(a) - lv(b) || ex.order!(a.word) - ex.order!(b.word))
  }
  const fresh: Card[] = []
  for (let i = 0, more = true; more; i++) {
    more = false
    for (const q of queues.values())
      if (i < q.length) {
        fresh.push(q[i]!)
        more = true
      }
  }
  const left = Math.max(0, perDay - startedTodayAll(m, now))
  return { due: due.map(([, c]) => c), fresh, left, words }
}

// Сколько новых войдёт в уроки сегодня: общий лимит на все упражнения.
export function freshToday(o: Overview): number {
  return Math.min(o.fresh.length, o.left)
}

// extra > 0 — «ещё N новых» сверх дневного лимита, когда повторять нечего.
export function build(o: Overview, rnd: () => number = Math.random, extra = 0, size = SIZE): Card[] {
  const out: Card[] = []
  const used = new Set<string>()
  const take = (c: Card) => {
    if (out.length >= size || used.has(c.word.id)) return false
    used.add(c.word.id)
    out.push(c)
    return true
  }
  for (const c of o.due) take(c)
  let left = o.left
  let more = extra
  for (const c of o.fresh) {
    if (out.length >= size) break
    if (left > 0) {
      if (take(c)) left--
    } else if (more > 0 && take(c)) more--
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

// Подачи урока (docs/app.md, «Подача»): новые — основной; BOARD и больше повторов упражнения с раскладкой из слов —
// BOARD из них одной раскладкой. У остальных повторов подача по кругу: основная — каждый третий (по числу прошлых
// ответов), в другие разы — другие подачи по порядку Exercise.hows (раскладка из одной карточки — Exercise.asks —
// среди них); нет данных для подачи (can: фраза для phrase) — основная. Вопрос показа (Exercise.ask, случайность —
// rnd) выбирается тут же: у «во фразе» — среди тех, для которых есть фраза. vary — какие подачи кроме основной разрешены
// в повторах (настройка): выключенной нет в круге, круг идёт по оставшимся.
export function steps(cards: Card[], m: Memory, can: (how: How, c: Card) => boolean, rnd: () => number = Math.random, vary: readonly How[] = VARY): Step[] {
  const boards = new Map<AnyExercise, Step>()
  for (const ex of new Set(cards.map((c) => c.ex))) {
    const due = cards.filter((c) => c.ex === ex && !c.fresh)
    if (vary.includes('board') && ex.hows.includes('board') && !ex.asks && due.length >= BOARD) boards.set(ex, { how: 'board', cards: due.slice(0, BOARD), retry: false })
  }
  const out: Step[] = []
  for (const c of cards) {
    const board = boards.get(c.ex)
    if (board?.cards.includes(c)) {
      if (board.cards[0] === c) out.push(board)
      continue
    }
    const [main] = c.ex.hows
    const others = c.fresh ? [] : c.ex.hows.filter((h) => h !== main && vary.includes(h) && (h !== 'board' || !!c.ex.asks))
    const r = reps(m, c.ex.id, c.word.id)
    let how = others.length === 0 || r % 3 === 0 ? main! : others[(r % 3) - 1]! ?? others[0]!
    let card = c
    if (c.ex.ask) {
      const prev = last(m, c.ex.id, c.word.id)
      const x = rnd()
      const only = how === 'phrase' ? (c.ex.asks?.(c.word) ?? []).filter((q) => can('phrase', { ...c, q })) : undefined
      const q = c.ex.ask(c.word, prev, x, only)
      card = { ...c, q }
    }
    if (how !== main && !can(how, card)) how = main!
    out.push({ how, cards: [card], retry: false })
  }
  return out
}

// вопросы шага по строкам: у раскладки из одной карточки — все её вопросы (Exercise.asks), иначе — карточка и её q
export type Question = { card: Card; q?: string }
export function questions(s: Step): Question[] {
  const [one] = s.cards
  if (s.how === 'board' && s.cards.length === 1 && one!.ex.asks) return one!.ex.asks(one!.word).map((q) => ({ card: one!, q }))
  return s.cards.map((card) => ({ card, q: card.q }))
}

// Ответы по строкам шага → итог по карточке, одно место для журнала, разбора и повтора ошибки:
// - ok — верны все её строки; given — в журнал: key ответа, у карточки с несколькими строками — key неверных через
//   запятую («2s:fahrt,2p:fährt»: в формах бывает пробел — «stehst auf»), все верны — пусто;
// - got — ответы для разбора: неверные строки, а если все верны — все; q — вопрос разбора и повтора ошибки в конце
//   урока: первой неверной строки, а если все верны — первой строки.
export const SEP = ','
export type Result = { card: Card; ok: boolean; given: string; got: unknown[]; q?: string }
export function results(s: Step, as: unknown[]): Result[] {
  const qs = questions(s)
  return s.cards.map((card) => {
    const mine = qs.map((x, k) => [x, as[k]] as const).filter(([x]) => x.card === card)
    const bad = mine.filter(([, a]) => !card.ex.check(card.word, a as never))
    const ok = bad.length === 0
    const given = mine.length === 1 ? card.ex.key(mine[0]![1] as never) : bad.map(([, a]) => card.ex.key(a as never)).join(SEP)
    const show = ok ? mine : bad
    return { card, ok, given, got: show.map(([, a]) => a), q: show[0]![0].q }
  })
}
