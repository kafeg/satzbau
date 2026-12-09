// Сборка урока (docs/app.md, «Урок»): сначала пора повторить, потом новые по порядку пула.
import { pick } from './asked.ts'
import { type AnyExercise, quiz } from './exercises/exercise.ts'
import { type Memory, begunToday, dueIn, empty, last, learned, seen, startedToday } from './srs.ts'
import { type Prefs, VARIES, type Vary } from './settings.ts'
import { type How, LEVELS, type Word, askOf, isLexeme, speaks, texted, writes } from './types.ts'

// q — вопрос показа (у спряжения — лицо, Exercise.ask), у рода и множественного его нет; open — вопросы, которые
// можно задать сейчас (Exercise.ready: у «nicht или kein» — фразы из слов, прошедших вход)
export type Card = { ex: AnyExercise; word: Word; fresh: boolean; q?: string; open?: string[] }
// шаг урока: подача и её карточки — у раскладки из слов (род) их несколько, у остальных одна; mix ∈ [0, 1) — порядок
// вариантов на этот показ у упражнения с Exercise.mix (arrange), выбран при сборке шагов и при перерисовке не меняется
export type Step = { how: How; cards: Card[]; retry: boolean; mix?: number }

// варианты в порядке показа: у шага с mix — перестановка, детерминированная по mix; без него — как есть
export function arrange<T>(xs: T[], mix: number | undefined): T[] {
  if (mix === undefined) return xs
  const out = [...xs]
  // mulberry32 от mix: целочисленный, без потери точности; место — по старшим битам
  let a = Math.floor(mix * 2 ** 32) >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

// поле фразы и подсказки карточки: с вопросом показа — «pres:2s»
export const fieldOf = (c: Card) => (c.q ? `${c.ex.field}:${c.q}` : c.ex.field)
// раскладка собирается, когда в уроке столько повторов упражнения с подачей board
export const BOARD = 6
// места новым по долгу повторов (лесенка): долг до одного урока — 3 из 10, до двух — 2, больше — 1, но не меньше одного
export const LADDER = [0.3, 0.2, 0.1] as const
export function freshSlots(size: number, due: number): number {
  const k = due <= size ? 0 : due <= 2 * size ? 1 : 2
  return Math.max(1, Math.round(size * LADDER[k]))
}

export type Overview = {
  due: Card[]
  fresh: Card[]
  // сколько новых ещё можно сегодня — на все упражнения вместе
  left: number
  // числа пула: words — слова (числа темы и уровня), items — всё, что у упражнений, с буквами (строка упражнения)
  words: Counts
  items: Counts
}
export type Counts = { learned: number; learning: number; untouched: number }

// pool — слова выбора (уровень и тема): новые и числа слов; all — все слова базы: повторы идут из всех начатых
// карточек на любом уровне и в любой теме (docs/app.md, «Урок», п. 2). perDay — новых в день (настройка, как «новых
// карточек в день» у Anki). gate — входы (docs/app.md, «Вход»): новые карточки только у них; у другого упражнения
// карточка слова, прошедшего вход, впервые — повтор со сроком «сейчас». open — упражнение открыто (курс, docs/course.md):
// закрытое не даёт первых карточек — ни новых у входа, ни первой после входа; повторы начатых идут, как у всех
export function overview(pool: Word[], all: Word[], exs: AnyExercise[], m: Memory, now: number, perDay: number, gate = exs.filter((e) => e.entry), open: (ex: AnyExercise) => boolean = () => true): Overview {
  const due: [number, Card][] = []
  // очередь новых — у входа по части речи: части речи идут по очереди; первой — та, где сегодня начато меньше всего:
  // при долге новым 1–2 места, и без этого их всегда брала бы одна и та же очередь
  const queues = new Map<string, Card[]>()
  const today = new Map<string, number>()
  const qk = (ex: AnyExercise, w: Word) => `${ex.id} ${w.pos}`
  const words: Counts = { learned: 0, learning: 0, untouched: 0 }
  const items: Counts = { learned: 0, learning: 0, untouched: 0 }
  const inPool = new Set(pool.map((w) => w.id))
  const known = (id: string) => gate.some((g) => seen(m, g.id, id))
  // у упражнения с Exercise.ready карточка есть, только пока есть что спросить: иначе её нет ни в новых, ни в повторах
  const ready = (ex: AnyExercise, w: Word) => (ex.ready ? { open: ex.ready(w, known) } : {})
  const shut = (o: { open?: string[] }) => o.open?.length === 0
  for (const word of all) {
    const mine = exs.filter((ex) => ex.fits(word))
    if (mine.length === 0) continue
    // числа — по открытым упражнениям: закрытое ещё не учится
    const on = mine.filter(open)
    if (inPool.has(word.id) && on.length > 0) {
      const asked = on.filter((ex) => seen(m, ex.id, word.id))
      const k = asked.length === 0 ? 'untouched' : asked.length === on.length && on.every((ex) => learned(m, ex.id, word.id)) ? 'learned' : 'learning'
      items[k]++
      // буква, клетка правила и ступень чисел — не слова: в числах темы их нет (иначе у всех тем одна и та же прибавка)
      if (isLexeme(word)) words[k]++
    }
    for (const ex of mine) {
      if (ex.entry && begunToday(m, ex.id, word.id, now)) today.set(qk(ex, word), (today.get(qk(ex, word)) ?? 0) + 1)
      const d = dueIn(m, ex.id, word.id, now) ?? (!ex.entry && open(ex) && known(word.id) ? 0 : null)
      const o = d !== null && d <= 0 ? ready(ex, word) : null
      if (o && !shut(o)) due.push([d!, { ex, word, fresh: false, ...o }])
    }
  }
  for (const word of pool)
    for (const ex of exs)
      if (ex.entry && open(ex) && ex.fits(word) && !seen(m, ex.id, word.id)) {
        const o = ready(ex, word)
        if (shut(o)) continue
        const k = qk(ex, word)
        if (!queues.has(k)) queues.set(k, [])
        queues.get(k)!.push({ ex, word, fresh: true, ...o })
      }
  due.sort((a, b) => a[0] - b[0])
  // очередь новых — порядок пула или свой (Exercise.order) внутри уровня; очереди сливаются по очереди
  for (const q of queues.values()) {
    const ex = q[0]!.ex
    const lv = (c: Card) => LEVELS.indexOf(c.word.level)
    if (ex.order) q.sort((a, b) => lv(a) - lv(b) || ex.order!(a.word) - ex.order!(b.word))
  }
  const fresh: Card[] = []
  const order = [...queues].sort(([a], [b]) => (today.get(a) ?? 0) - (today.get(b) ?? 0)).map(([, q]) => q)
  for (let i = 0, more = true; more; i++) {
    more = false
    for (const q of order)
      if (i < q.length) {
        fresh.push(q[i]!)
        more = true
      }
  }
  const left = Math.max(0, perDay - gate.reduce((n, g) => n + startedToday(m, g.id, now), 0))
  return { due: due.map(([, c]) => c), fresh, left, words, items }
}

// Сколько новых войдёт в уроки сегодня: общий лимит на все упражнения.
export function freshToday(o: Overview): number {
  return Math.min(o.fresh.length, o.left)
}

// состав ближайшего урока: столько повторов и новых соберёт build с теми же настройками (подпись на главной)
export function upcoming(o: Overview, size: number, extra: number): { due: number; fresh: number } {
  const cs = build(o, size, () => 0, extra)
  const fresh = cs.filter((c) => c.fresh).length
  return { due: cs.length - fresh, fresh }
}

// Фишер–Йетс на месте
function shuffle<T>(xs: T[], rnd: () => number): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[xs[i], xs[j]] = [xs[j]!, xs[i]!]
  }
  return xs
}

// size — карточек в уроке (настройка); extra > 0 — «ещё N новых» сверх дневного лимита, когда повторять нечего.
export function build(o: Overview, size: number, rnd: () => number, extra = 0): Card[] {
  const out: Card[] = []
  const used = new Set<string>()
  const take = (c: Card) => {
    if (out.length >= size || used.has(c.word.id)) return false
    used.add(c.word.id)
    out.push(c)
    return true
  }
  // новым — места по лесенке и при большом долге, пока не исчерпан лимит дня: иначе при редких заходах новых не будет
  // никогда (docs/app.md, «Урок», п. 3); места, которые новые не заняли, добирают повторы
  const room = size - Math.min(freshSlots(size, o.due.length), o.left, o.fresh.length)
  for (const c of o.due) if (out.length < room) take(c)
  let left = o.left
  let more = extra
  for (const c of o.fresh) {
    if (out.length >= size) break
    if (left > 0) {
      if (take(c)) left--
    } else if (more > 0 && take(c)) more--
  }
  for (const c of o.due) take(c)
  return shuffle(out, rnd)
}

// занятие части модуля (docs/course.md, «Части»): все её новые карточки по порядку и повторы, без лимита дня и размера
export function whole(o: Overview): Card[] {
  const used = new Set<string>()
  return [...o.fresh, ...o.due].filter((c) => !used.has(c.word.id) && used.add(c.word.id))
}

// домашка модуля (docs/course.md, «Модуль»): каждый элемент — одна карточка открытого упражнения, перемешаны. Начатый —
// упражнением, где он ещё не выучен (иначе первым начатым), повторной подачей; не начатый — знакомством у входа
export function practice(words: Word[], exs: AnyExercise[], m: Memory, open: (ex: AnyExercise) => boolean, rnd: () => number): Card[] {
  const known = (id: string) => exs.some((e) => e.entry && seen(m, e.id, id))
  const out: Card[] = []
  for (const word of words) {
    const on = exs.filter((ex) => open(ex) && ex.fits(word))
    const begun = on.filter((ex) => seen(m, ex.id, word.id))
    const ex = begun.find((x) => !learned(m, x.id, word.id)) ?? begun[0] ?? on.find((x) => x.entry)
    const o = ex?.ready ? { open: ex.ready(word, known) } : {}
    if (ex && o.open?.length !== 0) out.push({ ex, word, fresh: !seen(m, ex.id, word.id), ...o })
  }
  return shuffle(out, rnd)
}

// тест модуля (docs/course.md, «Тесты»): элемент — карточкой своего открытого входа из exs, в порядке модуля
export const exam = (words: Word[], exs: AnyExercise[], open: (ex: AnyExercise) => boolean): Card[] =>
  words.flatMap((word) => {
    const ex = exs.find((x) => x.entry && open(x) && x.fits(word))
    return ex ? [{ ex, word, fresh: false }] : []
  })

// шаги теста: каждая карточка один раз вперемешку, без знакомства, подачей теста (how); у элемента её нет — основной с
// вопросом (quiz)
export function checkup(cards: Card[], can: (how: How, c: Card) => boolean, rnd: () => number, how?: How): Step[] {
  return steps(shuffle([...cards], rnd), empty(), can, [], rnd).map((s) => {
    const c = s.cards[0]!
    if (!how || !c.ex.hows.includes(how)) return s
    const card = c.ex.ask ? { ...c, q: c.ex.ask(c.word, undefined, rnd(), c.open, how) } : c
    return can(how, card) && answerable(how, card) ? { ...s, how, cards: [card] } : s
  })
}

// ответить этой подачей у карточки можно: она есть у элемента (Exercise.has); письмом и голосом — если есть верная форма
// (у «kein Pl.» нет). Микрофон и распознавание заранее не проверяем: не сработали — это видно на самой карточке
export const answerable = (how: How, c: Card) =>
  (c.ex.has?.(c.word, how) ?? true) && (!texted(how) || (c.ex.text?.forms(c.word, c.q, how).length ?? 0) > 0)

// подача среди возможных в повторах, только если включены (vary) и её вопрос, и её ответ; что выключить нельзя — всегда
const optional = (a: string) => (VARIES as readonly string[]).includes(a)
const varied = (h: How, vary: readonly Vary[]) =>
  (!optional(askOf(h)) || vary.includes(askOf(h) as Vary)) && (!writes(h) || vary.includes('write')) && (!speaks(h) || vary.includes('speak'))

// настройки подач одним списком для steps: vary, письмо и голос — свои ключи (docs/app.md, «Подача»)
export const varyOf = (p: Pick<Prefs, 'vary' | 'write' | 'speak'>): Vary[] => [...p.vary, ...(p.write ? ['write' as const] : []), ...(p.speak ? ['speak' as const] : [])]

// Подачи урока (docs/app.md, «Подача»): новые — основной (первая в Exercise.hows), первый показ карточки, повтор
// ошибки — основной с вопросом (quiz: у входа знакомство только у новой); BOARD и больше
// повторов упражнения с раскладкой из слов — BOARD из них одной раскладкой. У остальных повторов подача случайная на
// каждый показ (rnd): основная — с долей MAIN, иначе любая из остальных включённых (vary — настройка) поровну, раскладка
// из одной карточки (Exercise.asks) среди них. Случайно, а не по счёту ответов: доли не зависят от того, как часто FSRS
// показывает карточку. Нет данных для подачи (can: фраза для phrase; answerable: есть что писать) — основная. Вопрос
// показа (Exercise.ask) выбирается тут же, по подаче: у «во фразе» — среди тех, для которых есть фраза; откат на основную —
// вопрос заново.
export const MAIN = 1 / 3
export function steps(cards: Card[], m: Memory, can: (how: How, c: Card) => boolean, vary: readonly Vary[], rnd: () => number): Step[] {
  const boards = new Map<AnyExercise, Step>()
  for (const ex of new Set(cards.map((c) => c.ex))) {
    const due = cards.filter((c) => c.ex === ex && !c.fresh && seen(m, ex.id, c.word.id))
    if (vary.includes('board') && ex.hows.includes('board') && !ex.asks && due.length >= BOARD) boards.set(ex, { how: 'board', cards: due.slice(0, BOARD), retry: false })
  }
  const out: Step[] = []
  for (const c of cards) {
    const board = boards.get(c.ex)
    if (board?.cards.includes(c)) {
      if (board.cards[0] === c) out.push(board)
      continue
    }
    const main = c.fresh ? c.ex.hows[0]! : quiz(c.ex)
    const first = c.fresh || !seen(m, c.ex.id, c.word.id)
    const others = first ? [] : c.ex.hows.filter((h) => h !== main && askOf(h) !== 'intro' && varied(h, vary) && (h !== 'board' || !!c.ex.asks) && answerable(h, c))
    const y = others.length === 0 ? 0 : rnd()
    let how = y < MAIN ? main : pick(others, (y - MAIN) / (1 - MAIN))
    const prev = c.ex.ask ? last(m, c.ex.id, c.word.id) : undefined
    const x = c.ex.ask ? rnd() : 0
    const asked = (h: How): Card => {
      if (!c.ex.ask) return c
      const only = c.open ?? (askOf(h) === 'phrase' ? (c.ex.asks?.(c.word) ?? []).filter((q) => can(h, { ...c, q })) : undefined)
      return { ...c, q: c.ex.ask(c.word, prev, x, only, h) }
    }
    let card = asked(how)
    // нет данных для подачи — основная, и вопрос показа заново: у Perfekt он от подачи
    if (how !== main && !(can(how, card) && answerable(how, card))) {
      how = main
      card = asked(how)
    }
    out.push({ how, cards: [card], retry: false, ...(c.ex.mix ? { mix: rnd() } : {}) })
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
  // знакомство: «Дальше» — ответ «ещё не знаю», как ошибка (ok: 0); карточка возвращается в конец урока вопросом
  if (askOf(s.how) === 'intro') return s.cards.map((card) => ({ card, ok: false, given: '', got: [] }))
  // письмом и голосом — одна карточка, одна строка: написанное или распознанное читает упражнение (Exercise.text),
  // проверяет его же check; в журнал — оно, с вопросом показа: «2s:fahrst»
  if (texted(s.how)) {
    const [card] = s.cards as [Card]
    const tx = card.ex.text
    // подачу текстом steps даёт только упражнению с ответом текстом (answerable)
    if (!tx) throw new Error(`${card.ex.id}: ${s.how} без Exercise.text`)
    const text = String(as[0]).trim()
    const a = tx.read(card.word, text, card.q, s.how)
    return [{ card, ok: card.ex.check(card.word, a, s.how), given: card.q ? `${card.q}:${text}` : text, got: [a], q: card.q }]
  }
  const qs = questions(s)
  return s.cards.map((card) => {
    const mine = qs.map((x, k) => [x, as[k]] as const).filter(([x]) => x.card === card)
    const bad = mine.filter(([, a]) => !card.ex.check(card.word, a, s.how))
    const ok = bad.length === 0
    const given = mine.length === 1 ? card.ex.key(mine[0]![1]) : bad.map(([, a]) => card.ex.key(a)).join(SEP)
    const show = ok ? mine : bad
    return { card, ok, given, got: show.map(([, a]) => a), q: show[0]![0].q }
  })
}
