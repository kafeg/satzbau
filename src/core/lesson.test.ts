import { beforeAll, expect, test } from 'vitest'
import type { AnyExercise } from './exercises/exercise.ts'
import { conj } from './exercises/conj.ts'
import { perf } from './exercises/perf.ts'
import { gender as genderEx } from './exercises/gender.ts'
import { plural as plEx } from './exercises/plural.ts'
import { words as wordsEx } from './exercises/words.ts'
import { BOARD, MAIN, type Step, build, fieldOf, freshToday, overview, questions, results, steps, upcoming, varyOf } from './lesson.ts'
import { answer, count, next, start, swap } from './run.ts'
import { DEFAULTS, type Vary } from './settings.ts'
import { init, replay } from './srs.ts'
import { AUFSTEHEN, FAHREN, GEHEN, HABEN, KOENNEN, LERNEN, SEIN, noun } from './test-words.ts'
import { type Answer, type How, type Noun, askOf } from './types.ts'

const T0 = new Date(2026, 10, 26, 10).getTime()
const DAY = 86_400_000
const words = Array.from({ length: 40 }, (_, i) => noun(`W${String(i).padStart(2, '0')}`))
const keep = () => 0.99 // перемешивание без перестановок: порядок виден в тестах
const a = (i: number, ok: 0 | 1, t = T0, ex = 'gender'): Answer => ({ t, ex, word: words[i]!.id, ok, given: 'm' })
// род — вход: на нём проверяются новые (лесенка, лимит, порядок); мн. ч. — упражнение за входом
const gender: AnyExercise = { ...genderEx, entry: true }
const plural: AnyExercise = { id: 'plural', title: 'мн. ч.', pos: 'noun', fits: (w): w is Noun => w.pos === 'noun', check: () => true, key: String, hows: ['word'], field: 'plural' }

beforeAll(init)

test('сначала пора повторить, потом новые по порядку пула', () => {
  const m = replay([a(5, 0), a(7, 0)])
  const o = overview(words, words, [gender], m, T0 + DAY, DEFAULTS.perDay)
  const ids = build(o, DEFAULTS.size, keep).map((c) => c.word.lemma)
  expect(ids.slice(0, 2).sort()).toEqual(['W05', 'W07'])
  expect(ids).toHaveLength(10)
  expect(ids).toContain('W00')
  expect(ids).toContain('W09')
  expect(ids).not.toContain('W10')
  expect(build(o, DEFAULTS.size, keep).filter((c) => c.fresh)).toHaveLength(8)
})

test('новые в каждом уроке по лесенке долга: 7 + 3, 8 + 2, дальше 9 + 1; без лимита дня — только повторы', () => {
  const at = (due: number, size: number, perDay: number = DEFAULTS.perDay) => {
    const m = replay(Array.from({ length: due }, (_, i) => a(i, 0)))
    return upcoming(overview(words, words, [gender], m, T0 + DAY, perDay), size, 0)
  }
  // урок из 10: долг до урока — 3 новых, до двух уроков — 2, больше — 1, но не меньше одного
  expect(at(10, 10)).toEqual({ due: 7, fresh: 3 })
  expect(at(20, 10)).toEqual({ due: 8, fresh: 2 })
  expect(at(30, 10)).toEqual({ due: 9, fresh: 1 })
  // долг меньше урока — остаток занимают новые, как раньше
  expect(at(4, 10)).toEqual({ due: 4, fresh: 6 })
  // другие размеры урока — те же доли: 15 → 3 при долге до двух уроков, 20 → 6 при долге до урока
  expect(at(25, 15)).toEqual({ due: 12, fresh: 3 })
  expect(at(20, 20)).toEqual({ due: 14, fresh: 6 })
  // повторы — самые просроченные первыми
  const old = replay([...Array.from({ length: 29 }, (_, i) => a(i, 0, T0 + DAY)), a(29, 0)])
  expect(build(overview(words, words, [gender], old, T0 + 3 * DAY, DEFAULTS.perDay), 10, keep).map((c) => c.word.lemma)).toContain('W29')
  // лимит дня исчерпан — новые не занимают места
  expect(at(30, 10, 0)).toEqual({ due: 10, fresh: 0 })
  // новых нет в пуле — места добирают повторы
  const m = replay(Array.from({ length: 30 }, (_, i) => a(i, 0)))
  expect(upcoming(overview(words.slice(0, 30), words, [gender], m, T0 + DAY, DEFAULTS.perDay), 10, 0)).toEqual({ due: 10, fresh: 0 })
})

test('лимит новых в день; сверх лимита — только «ещё»', () => {
  const xs = Array.from({ length: DEFAULTS.perDay }, (_, i) => a(i, 1))
  const o = overview(words, words, [gender], replay(xs), T0 + 60_000, DEFAULTS.perDay)
  expect(o.left).toBe(0)
  expect(freshToday(o)).toBe(0)
  expect(build(o, DEFAULTS.size, keep)).toEqual([])
  expect(build(o, DEFAULTS.size, keep, 10).map((c) => c.word.lemma)[0]).toBe(`W${DEFAULTS.perDay}`)
  expect(freshToday(overview(words, words, [gender], replay(xs), T0 + DAY, DEFAULTS.perDay))).toBe(DEFAULTS.perDay)
})

test('вход: новые — только у него; у другого упражнения карточка слова, прошедшего вход, — сразу повтор', () => {
  const o = overview(words.slice(0, 3), words.slice(0, 3), [gender, plural], replay([a(1, 0)]), T0 + 60_000, DEFAULTS.perDay)
  expect(o.fresh.map((c) => `${c.ex.id} ${c.word.lemma}`)).toEqual(['gender W00', 'gender W02'])
  expect(o.due.map((c) => `${c.ex.id} ${c.word.lemma} ${c.fresh}`)).toEqual(['plural W01 false'])
  // урок одного упражнения — с тем же входом
  const one = overview(words.slice(0, 3), words.slice(0, 3), [plural], replay([a(1, 0)]), T0 + 60_000, DEFAULTS.perDay, [gender])
  expect([one.fresh.length, one.due.length]).toEqual([0, 1])
  expect(overview(words.slice(0, 3), words.slice(0, 3), [plural], replay([]), T0, DEFAULTS.perDay, [gender]).due).toEqual([])
  // первый показ — основной подачей, как новое
  const ss = steps(o.due, replay([a(1, 0)]), () => true, DEFAULTS.vary, () => 0.99)
  expect(ss[0]!.how).toBe('word')
})



test('курс: закрытое упражнение не даёт первых карточек, а его повторы идут; числа — по открытым', () => {
  const three = words.slice(0, 3)
  const only = (ex: AnyExercise) => ex.id === 'gender'
  // W01 прошло вход, W02 — начато во мн. ч. (свободный режим раньше), его повтор пора
  const m = replay([a(1, 1), a(2, 0, T0 - 10 * DAY, 'plural'), a(2, 1)])
  const o = overview(three, three, [gender, plural], m, T0 + 60_000, DEFAULTS.perDay, [gender], only)
  expect(o.fresh.map((c) => `${c.ex.id} ${c.word.lemma}`)).toEqual(['gender W00'])
  expect(o.due.map((c) => `${c.ex.id} ${c.word.lemma}`)).toEqual(['plural W02'])
  expect(o.items).toEqual({ learned: 0, learning: 2, untouched: 1 })
  // закрыт и вход — новых нет совсем
  expect(overview(three, three, [gender, plural], replay([]), T0, DEFAULTS.perDay, [gender], () => false).fresh).toEqual([])
})

test('одно слово — один раз за урок', () => {
  const m = replay([a(0, 0), a(0, 0, T0, 'plural')])
  const cards = build(overview(words.slice(0, 2), words.slice(0, 2), [gender, plural], m, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  expect(cards.map((c) => c.word.lemma).sort()).toEqual(['W00', 'W01'])
})

test('слова, которым упражнение не подходит, не берутся', () => {
  const pl = noun('Eltern', [], { number: 'pl' })
  expect(overview([pl], [pl], [gender], replay([]), T0, DEFAULTS.perDay).fresh).toEqual([])
})

test('лимит новых — у входа: первые ответы других упражнений его не тратят', () => {
  const xs = Array.from({ length: DEFAULTS.perDay / 2 }, (_, i) => a(i, 1))
  const ys = Array.from({ length: DEFAULTS.perDay / 2 }, (_, i) => a(i, 1, T0, 'plural'))
  expect(overview(words, words, [gender, plural], replay([...xs, ...ys]), T0 + 60_000, DEFAULTS.perDay).left).toBe(DEFAULTS.perDay / 2)
})

const all = () => true
const none = () => false

test('подачи: новые — основной; повтор — случайно: основная с долей MAIN, иначе другая, если есть фраза', () => {
  // W00 отвечен раз, W01 — трижды, W02 — новое
  const m = replay([a(0, 0), a(1, 0), a(1, 0, T0 + DAY), a(1, 0, T0 + 2 * DAY)])
  const cards = build(overview(words.slice(0, 3), words.slice(0, 3), [gender], m, T0 + 4 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  const how = (ss: ReturnType<typeof steps>, l: string) => ss.find((s) => s.cards[0]!.word.lemma === l)!.how
  const ss = steps(cards, m, all, DEFAULTS.vary, () => MAIN + 0.01)
  expect(how(ss, 'W00')).toBe('phrase')
  expect(how(ss, 'W01')).toBe('phrase')
  expect(how(ss, 'W02')).toBe('word')
  expect(how(steps(cards, m, all, DEFAULTS.vary, () => MAIN - 0.01), 'W01')).toBe('word')
  expect(how(steps(cards, m, none, DEFAULTS.vary, () => 0.9), 'W00')).toBe('word')
  // доли не зависят от числа ответов: основная — около трети показов
  let x = 0
  const seq = () => (x = (x + 0.6180339887) % 1)
  const n = Array.from({ length: 300 }, () => steps(cards, m, all, DEFAULTS.vary, seq)).filter((ss) => how(ss, 'W01') === 'word').length
  expect(Math.abs(n / 300 - MAIN)).toBeLessThan(0.05)
})

test('раскладка: BOARD повторов упражнения с board — один шаг; меньше — по одной', () => {
  const m = replay(Array.from({ length: BOARD }, (_, i) => a(i, 0)))
  const cards = build(overview(words, words, [gender], m, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  const ss = steps(cards, m, none, DEFAULTS.vary, Math.random)
  const board = ss.filter((s) => s.how === 'board')
  expect(board).toHaveLength(1)
  expect(board[0]!.cards).toHaveLength(BOARD)
  expect(board[0]!.cards.every((c) => !c.fresh)).toBe(true)
  expect(ss.flatMap((s) => s.cards)).toHaveLength(cards.length)
  const few = replay(Array.from({ length: BOARD - 1 }, (_, i) => a(i, 0)))
  expect(steps(build(overview(words, words, [gender], few, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep), few, none, DEFAULTS.vary, Math.random).some((s) => s.how === 'board')).toBe(false)
})

test('упражнение без board раскладкой не спрашивается', () => {
  const xs = Array.from({ length: BOARD }, (_, i) => a(i, 0, T0, 'plural'))
  const m = replay(xs)
  const ss = steps(build(overview(words, words, [plural], m, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m, all, DEFAULTS.vary, Math.random)
  expect(ss.some((s) => s.how === 'board')).toBe(false)
  expect(ss.every((s) => s.cards.length === 1)).toBe(true)
})

// спряжение: лицо — вопрос показа, раскладка «все лица» — одна карточка
const verbs = [FAHREN, LERNEN, GEHEN, KOENNEN, HABEN, SEIN]
const va = (w: (typeof verbs)[number], ok: 0 | 1, given: string, t = T0): Answer => ({ t, ex: 'conj', word: w.id, ok, given })

test('новые «Слов»: глаголы — в своём порядке (Exercise.order), части речи — по очереди', () => {
  // пул — существительные, потом глаголы (core/pool.ts)
  const ws = [...words.slice(0, 3), ...verbs].map((w) => ({ ...w, ru: `ru ${w.lemma}` }))
  const o = overview(ws, ws, [wordsEx], replay([]), T0, DEFAULTS.perDay)
  expect(o.fresh.map((c) => c.word.lemma)).toEqual(['W00', 'sein', 'W01', 'haben', 'W02', 'können', 'lernen', 'gehen', 'fahren'])
})

test('при долге новое место — по кругу: первой идёт часть речи, где сегодня начато меньше', () => {
  const ws = [...words.slice(0, 3), ...verbs].map((w) => ({ ...w, ru: `ru ${w.lemma}` }))
  const debt = Array.from({ length: 30 }, (_, i) => ({ ...a(i + 3, 0, T0 - DAY), ex: 'gender' }))
  const one = (as: Answer[]) => build(overview(ws, [...ws, ...words], [wordsEx, genderEx], replay([...debt, ...as]), T0, DEFAULTS.perDay), 10, keep).filter((c) => c.fresh)
  const w = (lemma: string): Answer => ({ t: T0, ex: 'words', word: ws.find((x) => x.lemma === lemma)!.id, ok: 0, given: '' })
  expect(one([]).map((c) => c.word.lemma)).toEqual(['W00'])
  expect(one([w('W00')]).map((c) => c.word.lemma)).toEqual(['sein'])
  expect(one([w('W00'), w('sein')]).map((c) => c.word.lemma)).toEqual(['W01'])
})

test('лицо выбирается при сборке шагов, детерминированно; после ошибки — то же', () => {
  const m = replay([va(FAHREN, 0, '2p:fährt')])
  const cards = build(overview([FAHREN, LERNEN], [FAHREN, LERNEN], [conj], m, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  const a = steps(cards, m, none, DEFAULTS.vary, () => 0.5)
  const b = steps(cards, m, none, DEFAULTS.vary, () => 0.5)
  expect(a.map((s) => s.cards[0]!.q)).toEqual(b.map((s) => s.cards[0]!.q))
  expect(a.find((s) => s.cards[0]!.word === FAHREN)!.cards[0]!.q).toBe('2p')
  expect(a.every((s) => s.cards[0]!.q)).toBe(true)
  expect(fieldOf(a[0]!.cards[0]!)).toMatch(/^pres:/)
})

test('«все лица» — одна карточка среди подач повтора; нет фразы — основная, а не раскладка', () => {
  const noPhrase = (h: string) => h !== 'phrase'
  const m1 = replay(verbs.map((w) => va(w, 1, '1s:x')))
  const at = (can: (h: How) => boolean, y: number) =>
    steps(build(overview(verbs, verbs, [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m1, can, DEFAULTS.vary, () => y)
  // подачи повтора: phrase, board — раскладка одной карточкой, а не из шести глаголов
  expect(at(all, 0.9).every((s) => s.how === 'board' && s.cards.length === 1)).toBe(true)
  expect(at(all, 0.4).every((s) => s.how === 'phrase')).toBe(true)
  expect(at(noPhrase, 0.4).every((s) => s.how === 'word')).toBe(true)
  expect(at(all, 0.2).every((s) => s.how === 'word')).toBe(true)
})

test('настройки урока — параметры: новых в день, карточек в уроке, подачи в повторах', () => {
  // новых в день: 10 — после 10 начатых сегодня новых нет; 30 — ещё есть
  const xs = Array.from({ length: 10 }, (_, i) => a(i, 1))
  expect(overview(words, words, [gender], replay(xs), T0 + 60_000, 10).left).toBe(0)
  expect(overview(words, words, [gender], replay(xs), T0 + 60_000, 30).left).toBe(20)
  expect(overview(words, words, [gender], replay([]), T0, 10).left).toBe(10)
  // карточек в уроке
  expect(build(overview(words, words, [gender], replay([]), T0, 30), 15, keep)).toHaveLength(15)
  // «во фразе» выключена: в повторах её нет, остаются основная и раскладка; раскладка выключена — её нет и из слов
  const m1 = replay(verbs.map((w) => va(w, 1, '1s:x')))
  const c1 = build(overview(verbs, verbs, [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  expect(steps(c1, m1, all, ['board'], () => 0.5).every((s) => s.how === 'board')).toBe(true)
  expect(steps(c1, m1, all, [], () => 0.5).every((s) => s.how === 'word')).toBe(true)
  const m6 = replay(Array.from({ length: BOARD }, (_, i) => a(i, 0)))
  const c6 = build(overview(words, words, [gender], m6, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  expect(steps(c6, m6, none, ['phrase'], Math.random).some((s) => s.how === 'board')).toBe(false)
  expect(steps(c6, m6, all, ['board'], Math.random).some((s) => s.how === 'phrase')).toBe(false)
})

test('«во фразе»: лицо — среди тех, для которых есть фраза; после ошибки — то же, а нет фразы — основная', () => {
  const m1 = replay([va(FAHREN, 1, '1s:fahre')])
  const only2p = (h: string, c: { q?: string }) => h !== 'phrase' || c.q === '2p'
  const [s] = steps(build(overview([FAHREN], [FAHREN], [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m1, only2p, DEFAULTS.vary, () => 0.4)
  expect(s).toMatchObject({ how: 'phrase', cards: [{ q: '2p' }] })
  const bad = replay([va(FAHREN, 0, '3s:fahrt')])
  const [t] = steps(build(overview([FAHREN], [FAHREN], [conj], bad, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep), bad, only2p, DEFAULTS.vary, () => 0.4)
  expect(t).toMatchObject({ how: 'word', cards: [{ q: '3s' }] })
  // ошибка, а фраза для того же лица есть — во фразе с тем же лицом
  const bad2 = replay([va(FAHREN, 0, '2p:fährt')])
  const [u] = steps(build(overview([FAHREN], [FAHREN], [conj], bad2, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep), bad2, only2p, DEFAULTS.vary, () => 0.4)
  expect(u).toMatchObject({ how: 'phrase', cards: [{ q: '2p' }] })
})

test('вопрос показа от подачи (Perfekt): письмом — Partizip II; нет фразы — основная и вопрос заново', () => {
  const m = replay([{ t: T0, ex: 'perf', word: LERNEN.id, ok: 1, given: 'haben' }])
  const card = { ex: perf as AnyExercise, word: LERNEN, fresh: false }
  // первая случайность — подача: доля 0.3 среди «остальных» (phrase, word+write, phrase+write, …) — word+write
  const all = () => true
  const none = (h: How) => askOf(h) !== 'phrase'
  const pick = (r: number) => {
    let k = 0
    return () => (k++ === 0 ? r : 0)
  }
  const [s] = steps([card], m, all, ['phrase', 'write', 'speak'], pick(MAIN + (1 - MAIN) * 0.3))
  expect(s).toMatchObject({ how: 'word+write', cards: [{ q: 'pp' }] })
  const [t] = steps([card], m, none, ['phrase', 'write', 'speak'], pick(MAIN + 0.01))
  expect(t).toMatchObject({ how: 'word', cards: [{ q: 'aux' }] })
})

test('строки шага: раскладка из слов — карточки, «все лица» — лица одной карточки; запись — одна на карточку', () => {
  const c = { ex: conj, word: FAHREN, fresh: false, q: '2s' }
  const s: Step = { how: 'board', cards: [c], retry: false }
  const qs = questions(s)
  expect(qs.map((x) => x.q)).toEqual(['1s', '2s', '3s', '1p', '2p', '3p'])
  const good = FAHREN.pres.map((xs, k) => ({ p: qs[k]!.q, f: xs[0] }))
  // все верны: в журнал пусто, разбор — все строки и первое лицо (не случайное card.q)
  expect(results(s, good)).toEqual([{ card: c, ok: true, given: '', got: good, q: '1s' }])
  const bad = good.map((a) => (a.p === '2s' ? { ...a, f: 'fahrt' } : a.p === '2p' ? { ...a, f: 'fährt' } : a))
  expect(results(s, bad)).toEqual([{ card: c, ok: false, given: '2s:fahrt,2p:fährt', got: [bad[1], bad[4]], q: '2s' }])
  // разделитель — запятая: в формах бывает пробел
  const auf = { ex: conj, word: AUFSTEHEN, fresh: false, q: '1s' }
  const as = AUFSTEHEN.pres.map((xs, k) => ({ p: questions({ how: 'board', cards: [auf], retry: false })[k]!.q, f: k === 1 ? 'steht auf' : xs[0] }))
  expect(results({ how: 'board', cards: [auf], retry: false }, as)[0]!.given).toBe('2s:steht auf')
  // одна строка — key ответа
  const one: Step = { how: 'word', cards: [c], retry: false }
  expect(results(one, [{ p: '2s', f: 'fährst' }])[0]).toMatchObject({ ok: true, given: '2s:fährst' })
  // раскладка из слов: по строке на карточку
  const six = words.slice(0, 2).map((word) => ({ ex: gender, word, fresh: false }))
  const r = results({ how: 'board', cards: six, retry: false }, ['m', 'f'])
  expect(r.map((x) => [x.ok, x.given])).toEqual([[true, 'm'], [false, 'f']])
})

test('повторы — из всех начатых карточек: тема и уровень ограничивают только новые', () => {
  // начаты W00–W04 «прошлой темы», выбор — W20–W39 и уровень A1, а W05 начато на A2
  const a2 = noun('Weg', ['m'], { level: 'A2' })
  const xs = [...[0, 1, 2, 3, 4].map((i) => a(i, 0)), { t: T0, ex: 'gender', word: a2.id, ok: 0 as const, given: 'f' }]
  const m = replay(xs)
  const theme = words.slice(20)
  const o = overview(theme, [...words, a2], [gender], m, T0 + 10 * DAY, DEFAULTS.perDay)
  expect(o.due.map((c) => c.word.lemma).sort()).toEqual(['W00', 'W01', 'W02', 'W03', 'W04', 'Weg'])
  expect(o.fresh.every((c) => theme.includes(c.word as Noun))).toBe(true)
  // числа слов — только выбора
  expect(o.words.untouched).toBe(theme.length)
  expect(build(o, DEFAULTS.size, keep).filter((c) => !c.fresh)).toHaveLength(6)
})

test('счётчик урока — по карточкам: раскладка двигает его на шесть, знаменатель — «Карточек в уроке»', () => {
  const m = replay(Array.from({ length: 8 }, (_, i) => a(i, 0)))
  for (const size of [10, 15, 20]) {
    const cards = build(overview(words, words, [gender], m, T0 + DAY, DEFAULTS.perDay), size, keep)
    expect(cards).toHaveLength(size)
    const ss = steps(cards, m, none, DEFAULTS.vary, Math.random)
    expect(ss.some((s) => s.how === 'board')).toBe(true)
    let l = start(ss)
    const seen: string[] = []
    while (l.i < l.steps.length) {
      const c = count(l)
      expect(c.total).toBe(size)
      seen.push(`${c.from}-${c.to}`)
      l = next(answer(l, l.steps[l.i]!.cards.map(() => true)))
    }
    expect(seen[0]).toBe(`1-${BOARD}`)
    expect(seen.at(-1)).toBe(`${size}-${size}`)
  }
  // повтор ошибок — после всех карточек, по одной
  const one = build(overview(words, words, [gender], replay([]), T0, DEFAULTS.perDay), 10, keep)
  let l = start(steps(one, replay([]), none, DEFAULTS.vary, Math.random))
  l = next(answer(l, [false]))
  for (let i = 1; i < 10; i++) l = next(answer(l, [true]))
  expect(count(l)).toMatchObject({ from: 1, to: 1, total: 1, retry: true })
})

test('«Карточек в уроке» и «Новых в день» меняют состав урока и при значениях не по умолчанию', () => {
  // 5 к повтору, новых много
  const m = replay(Array.from({ length: 5 }, (_, i) => a(i, 0)))
  const at = (perDay: number, size: number) => upcoming(overview(words, words, [gender], m, T0 + DAY, perDay), size, 0)
  expect(at(10, 10)).toEqual({ due: 5, fresh: 5 })
  expect(at(10, 15)).toEqual({ due: 5, fresh: 10 })
  expect(at(10, 20)).toEqual({ due: 5, fresh: 10 })
  expect(at(20, 20)).toEqual({ due: 5, fresh: 15 })
  expect(at(30, 20)).toEqual({ due: 5, fresh: 15 })
  expect(at(30, 15)).toEqual({ due: 5, fresh: 10 })
  // состав — тот же, что соберёт build
  for (const [perDay, size] of [[10, 15], [30, 20]] as const) {
    const cs = build(overview(words, words, [gender], m, T0 + DAY, perDay), size, Math.random)
    expect(at(perDay, size)).toEqual({ due: cs.filter((c) => !c.fresh).length, fresh: cs.filter((c) => c.fresh).length })
  }
})

// повтор глаголов: подача по y = rnd() — основная до MAIN, дальше поровну среди включённых в порядке hows
const verbHows = (vary: Vary[], y: number) => {
  const m = replay(verbs.map((w) => va(w, 1, '1s:x')))
  return steps(build(overview(verbs, verbs, [conj], m, T0 + 400 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m, all, vary, () => y).map((s) => s.how)
}

test('в повторах — любая включённая подача hows, письмом тоже; письмо выключено — его нет', () => {
  const vary: Vary[] = [...DEFAULTS.vary, 'write']
  expect(new Set(verbHows(vary, 0.75))).toEqual(new Set(['word+write']))
  expect(new Set(verbHows(vary, 0.9))).toEqual(new Set(['phrase+write']))
  expect(new Set(verbHows(vary, 0.4))).toEqual(new Set(['phrase']))
  expect([0.4, 0.6, 0.75, 0.9, 0.99].flatMap((y) => verbHows(['phrase', 'board'], y)).every((h) => !h.includes('write'))).toBe(true)
})

test('новое и повтор ошибки — основной подачей; форма вне типов (Museum) упражнению не подходит: письмо — только в повторах', () => {
  expect(plEx.fits(noun('Museum', ['n'], { plural: ['Museen'] }))).toBe(false)
  const buch = noun('Buch', ['n'], { plural: ['Bücher'] })
  const m = replay([{ t: T0, ex: 'gender', word: buch.id, ok: 1, given: 'n' }])
  const [c] = build(overview([buch], [buch], [plEx], m, T0 + DAY, DEFAULTS.perDay, [gender]), DEFAULTS.size, keep)
  const [s] = steps([c!], m, all, varyOf(DEFAULTS), () => 0.99)
  expect(s!.how).toBe('word')
  const w: Step = { how: 'word+write', cards: [{ ...c!, fresh: false }], retry: false }
  expect(answer(start([w]), [false]).steps[1]!.how).toBe('word')
})

test('письмом в журнал — написанное, с лицом: «2s:fahrst»', () => {
  const m = replay([va(FAHREN, 1, '2s:fährst')])
  const [c] = build(overview([FAHREN], [FAHREN], [conj], m, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  const s: Step = { how: 'word+write', cards: [{ ...c!, q: '2s' }], retry: false }
  expect(results(s, ['fahrst'])[0]).toMatchObject({ ok: false, given: '2s:fahrst', q: '2s' })
  expect(results(s, ['faehrst'])[0]).toMatchObject({ ok: true, given: '2s:faehrst' })
})

test('голосом: подачи повтора, выключаются своим ключом; «ответить письмом» меняет подачу шага до ответа', () => {
  const on = varyOf(DEFAULTS)
  expect(on).toEqual(['phrase', 'board', 'write', 'speak'])
  expect(new Set(verbHows(on, 0.8))).toEqual(new Set(['word+speak']))
  expect(new Set(verbHows(on, 0.95))).toEqual(new Set(['phrase+speak']))
  expect([0.4, 0.6, 0.8, 0.95].flatMap((y) => verbHows(varyOf({ ...DEFAULTS, speak: false }), y)).some((h) => h.includes('speak'))).toBe(false)
  const s: Step = { how: 'word+speak', cards: [{ ex: conj, word: FAHREN, fresh: false, q: '2s' }], retry: false }
  expect(results(s, ['Du fährst'])[0]).toMatchObject({ ok: true, given: '2s:Du fährst' })
  const l = swap(start([s]))
  expect(l.steps[0]!.how).toBe('word+write')
  expect(swap(l)).toBe(l)
})
