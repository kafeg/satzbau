import { beforeAll, expect, test } from 'vitest'
import type { AnyExercise } from './exercises/exercise.ts'
import { conj } from './exercises/conj.ts'
import { gender } from './exercises/gender.ts'
import { plural as plEx } from './exercises/plural.ts'
import { BOARD, type Step, build, fieldOf, freshToday, mainOf, overview, questions, results, steps, upcoming, varyOf } from './lesson.ts'
import { answer, count, next, start, swap } from './run.ts'
import { DEFAULTS, type Vary } from './settings.ts'
import { init, replay } from './srs.ts'
import { AUFSTEHEN, FAHREN, GEHEN, HABEN, KOENNEN, LERNEN, SEIN, noun } from './test-words.ts'
import type { Answer, Noun } from './types.ts'

const T0 = new Date(2026, 10, 26, 10).getTime()
const DAY = 86_400_000
const words = Array.from({ length: 40 }, (_, i) => noun(`W${String(i).padStart(2, '0')}`))
const keep = () => 0.99 // перемешивание без перестановок: порядок виден в тестах
const a = (i: number, ok: 0 | 1, t = T0, ex = 'gender'): Answer => ({ t, ex, word: words[i]!.id, ok, given: 'm' })
const plural: AnyExercise = { id: 'plural', title: 'мн. ч.', pos: 'noun', after: 'gender', fits: (w): w is Noun => w.pos === 'noun', check: () => true, key: String, hows: ['word'], field: 'plural' }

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

test('after: новая карточка — только когда у слова начато первое упражнение', () => {
  const o = overview(words.slice(0, 3), words.slice(0, 3), [gender, plural], replay([a(1, 1)]), T0, DEFAULTS.perDay)
  expect(o.fresh.filter((c) => c.ex.id === 'plural').map((c) => c.word.lemma)).toEqual(['W01'])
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

test('лимит новых — общий на все упражнения', () => {
  const xs = Array.from({ length: DEFAULTS.perDay / 2 }, (_, i) => a(i, 1))
  const ys = Array.from({ length: DEFAULTS.perDay / 2 }, (_, i) => a(i, 1, T0, 'plural'))
  const o = overview(words, words, [gender, plural], replay([...xs, ...ys]), T0 + 60_000, DEFAULTS.perDay)
  expect(o.left).toBe(0)
  expect(build(o, DEFAULTS.size, keep).filter((c) => c.fresh)).toEqual([])
})

const all = () => true
const none = () => false

test('подачи: новые — основной; повтор — основной каждый третий, иначе во фразе, если есть фраза', () => {
  // W00 отвечен раз, W01 — дважды, W02 — трижды, W03 — новое
  const m = replay([a(0, 0), a(1, 0), a(1, 0, T0 + DAY), a(2, 0), a(2, 0, T0 + DAY), a(2, 0, T0 + 2 * DAY)])
  const cards = build(overview(words.slice(0, 4), words.slice(0, 4), [gender], m, T0 + 4 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  const how = (ss: ReturnType<typeof steps>, l: string) => ss.find((s) => s.cards[0]!.word.lemma === l)!.how
  const ss = steps(cards, m, all, DEFAULTS.vary, Math.random)
  expect(how(ss, 'W00')).toBe('phrase')
  expect(how(ss, 'W01')).toBe('phrase')
  expect(how(ss, 'W02')).toBe('word')
  expect(how(ss, 'W03')).toBe('word')
  expect(how(steps(cards, m, none, DEFAULTS.vary, Math.random), 'W00')).toBe('word')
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

test('новые глаголы — в порядке упражнения; очереди упражнений сливаются по очереди', () => {
  const o = overview([...verbs, ...words.slice(0, 3)], [...verbs, ...words.slice(0, 3)], [gender, conj], replay([]), T0, DEFAULTS.perDay)
  expect(o.fresh.filter((c) => c.ex === conj).map((c) => c.word.lemma)).toEqual(['sein', 'haben', 'können', 'lernen', 'gehen', 'fahren'])
  expect(o.fresh.slice(0, 4).map((c) => c.ex.id)).toEqual(['gender', 'conj', 'gender', 'conj'])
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

test('«все лица» — одна карточка, своё место в круге подач; нет фразы — основная, а не раскладка', () => {
  const noPhrase = (h: string) => h !== 'phrase'
  // второй повтор — место раскладки: одна карточка, а не раскладка из шести глаголов
  const m2 = replay(verbs.flatMap((w) => [va(w, 1, '1s:x'), va(w, 1, '1s:x', T0 + DAY)]))
  const s2 = steps(build(overview(verbs, verbs, [conj], m2, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m2, all, DEFAULTS.vary, Math.random)
  expect(s2.every((s) => s.how === 'board' && s.cards.length === 1)).toBe(true)
  // первый повтор — место фразы; фразы нет — основная
  const m1 = replay(verbs.map((w) => va(w, 1, '1s:x')))
  expect(steps(build(overview(verbs, verbs, [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m1, all, DEFAULTS.vary, Math.random).every((s) => s.how === 'phrase')).toBe(true)
  expect(steps(build(overview(verbs, verbs, [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m1, noPhrase, DEFAULTS.vary, Math.random).every((s) => s.how === 'word')).toBe(true)
  // третий — основная
  const m3 = replay(verbs.flatMap((w) => [va(w, 1, '1s:x'), va(w, 1, '1s:x', T0 + DAY), va(w, 1, '1s:x', T0 + 2 * DAY)]))
  expect(steps(build(overview(verbs, verbs, [conj], m3, T0 + 90 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m3, all, DEFAULTS.vary, Math.random).every((s) => s.how === 'word')).toBe(true)
})

test('настройки урока — параметры: новых в день, карточек в уроке, подачи в повторах', () => {
  // новых в день: 10 — после 10 начатых сегодня новых нет; 30 — ещё есть
  const xs = Array.from({ length: 10 }, (_, i) => a(i, 1))
  expect(overview(words, words, [gender], replay(xs), T0 + 60_000, 10).left).toBe(0)
  expect(overview(words, words, [gender], replay(xs), T0 + 60_000, 30).left).toBe(20)
  expect(overview(words, words, [gender], replay([]), T0, 10).left).toBe(10)
  // карточек в уроке
  expect(build(overview(words, words, [gender], replay([]), T0, 30), 15, keep)).toHaveLength(15)
  // «во фразе» выключена: в повторах её нет, круг — основная и раскладка; раскладка выключена — её нет и из слов
  const m1 = replay(verbs.map((w) => va(w, 1, '1s:x')))
  const c1 = build(overview(verbs, verbs, [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  expect(steps(c1, m1, all, ['board'], Math.random).every((s) => s.how === 'board')).toBe(true)
  expect(steps(c1, m1, all, [], Math.random).every((s) => s.how === 'word')).toBe(true)
  const m6 = replay(Array.from({ length: BOARD }, (_, i) => a(i, 0)))
  const c6 = build(overview(words, words, [gender], m6, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  expect(steps(c6, m6, none, ['phrase'], Math.random).some((s) => s.how === 'board')).toBe(false)
  expect(steps(c6, m6, all, ['board'], Math.random).some((s) => s.how === 'phrase')).toBe(false)
})

test('«во фразе»: лицо — среди тех, для которых есть фраза; после ошибки — то же, а нет фразы — основная', () => {
  const m1 = replay([va(FAHREN, 1, '1s:fahre')])
  const only2p = (h: string, c: { q?: string }) => h !== 'phrase' || c.q === '2p'
  const [s] = steps(build(overview([FAHREN], [FAHREN], [conj], m1, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m1, only2p, DEFAULTS.vary, () => 0)
  expect(s).toMatchObject({ how: 'phrase', cards: [{ q: '2p' }] })
  const bad = replay([va(FAHREN, 0, '3s:fahrt')])
  const [t] = steps(build(overview([FAHREN], [FAHREN], [conj], bad, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep), bad, only2p, DEFAULTS.vary, () => 0)
  expect(t).toMatchObject({ how: 'word', cards: [{ q: '3s' }] })
  // ошибка, а фраза для того же лица есть — во фразе с тем же лицом
  const bad2 = replay([va(FAHREN, 0, '2p:fährt')])
  const [u] = steps(build(overview([FAHREN], [FAHREN], [conj], bad2, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep), bad2, only2p, DEFAULTS.vary, () => 0)
  expect(u).toMatchObject({ how: 'phrase', cards: [{ q: '2p' }] })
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

test('круг повторов идёт по всем подачам hows: после фразы и раскладки — письмом; письмо выключено — его нет', () => {
  const at = (n: number, vary: Vary[] = [...DEFAULTS.vary, 'write']) => {
    const m = replay(verbs.flatMap((w) => Array.from({ length: n }, (_, i) => va(w, 1, '1s:x', T0 + i * DAY))))
    return steps(build(overview(verbs, verbs, [conj], m, T0 + 400 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m, all, vary, Math.random).map((s) => s.how)
  }
  expect(new Set(at(4))).toEqual(new Set(['word+write']))
  expect(new Set(at(5))).toEqual(new Set(['phrase+write']))
  expect(new Set(at(7))).toEqual(new Set(['phrase']))
  expect(at(4, ['phrase', 'board']).every((h) => !h.includes('write'))).toBe(true)
})

test('основная — первая подача, которой можно ответить: у Museum (форма вне типов) — письмом, и повтор ошибки тоже', () => {
  const museum = noun('Museum', ['n'], { plural: ['Museen'] })
  const m = replay([{ t: T0, ex: 'gender', word: museum.id, ok: 1, given: 'n' }])
  const [c] = build(overview([museum], [museum], [plEx], m, T0 + DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  expect(mainOf(c!)).toBe('word+write')
  const [s] = steps([c!], m, all, [], Math.random)
  expect(s!.how).toBe('word+write')
  const [r] = results(s!, ['Museums'])
  expect(r).toMatchObject({ ok: false, given: 'Museums' })
  expect(answer(start([s!]), [false]).steps[1]!.how).toBe('word+write')
  expect(results(s!, [' museen '])[0]).toMatchObject({ ok: true, given: 'museen' })
})

test('письмом в журнал — написанное, с лицом: «2s:fahrst»', () => {
  const m = replay([va(FAHREN, 1, '2s:fährst')])
  const [c] = build(overview([FAHREN], [FAHREN], [conj], m, T0 + 30 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep)
  const s: Step = { how: 'word+write', cards: [{ ...c!, q: '2s' }], retry: false }
  expect(results(s, ['fahrst'])[0]).toMatchObject({ ok: false, given: '2s:fahrst', q: '2s' })
  expect(results(s, ['faehrst'])[0]).toMatchObject({ ok: true, given: '2s:faehrst' })
})

test('голосом: подачи в круге, выключаются своим ключом; «ответить письмом» меняет подачу шага до ответа', () => {
  const at = (n: number, vary: Vary[]) => {
    const m = replay(verbs.flatMap((w) => Array.from({ length: n }, (_, i) => va(w, 1, '1s:x', T0 + i * DAY))))
    return steps(build(overview(verbs, verbs, [conj], m, T0 + 400 * DAY, DEFAULTS.perDay), DEFAULTS.size, keep), m, all, vary, Math.random).map((s) => s.how)
  }
  const on = varyOf(DEFAULTS)
  expect(on).toEqual(['phrase', 'board', 'write', 'speak'])
  expect(new Set(at(7, on))).toEqual(new Set(['word+speak']))
  expect(new Set(at(8, on))).toEqual(new Set(['phrase+speak']))
  expect(at(7, varyOf({ ...DEFAULTS, speak: false })).some((h) => h.includes('speak'))).toBe(false)
  const s: Step = { how: 'word+speak', cards: [{ ex: conj, word: FAHREN, fresh: false, q: '2s' }], retry: false }
  expect(results(s, ['Du fährst'])[0]).toMatchObject({ ok: true, given: '2s:Du fährst' })
  const l = swap(start([s]))
  expect(l.steps[0]!.how).toBe('word+write')
  expect(swap(l)).toBe(l)
})
