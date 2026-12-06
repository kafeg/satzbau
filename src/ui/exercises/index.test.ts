import { expect, test } from 'vitest'
import { conj } from '../../core/exercises/conj.ts'
import { EXERCISES } from '../../core/exercises/index.ts'
import { arrange, steps } from '../../core/lesson.ts'
import { empty } from '../../core/srs.ts'
import { AUFSTEHEN, BACKEN, FAHREN, LERNEN, noun } from '../../core/test-words.ts'
import { SCREENS, viewOf } from './index.ts'

test('у каждого упражнения есть экран, и лишних экранов нет', () => {
  expect(new Set(SCREENS.map((s) => s.ex))).toEqual(new Set(EXERCISES))
  expect(SCREENS).toHaveLength(EXERCISES.length)
})

test('у подачи упражнения есть данные экрана: во фразе — phrase, раскладка — board', () => {
  for (const e of EXERCISES) {
    expect(!!viewOf(e).phrase, e.id).toBe(e.hows.includes('phrase'))
    expect(!!viewOf(e).board, e.id).toBe(e.hows.includes('board'))
  }
})

test('у раскладки из слов варианты одни на все слова: Lesson берёт их у первой строки', () => {
  const words = [noun('Tisch'), noun('Lampe', ['f']), noun('Haus', ['n']), noun('Kilo', ['n', 'm']), noun('Meinungsverschiedenheit', ['f'])]
  for (const e of EXERCISES.filter((x) => x.hows.includes('board') && !x.asks)) {
    const labels = words.filter((w) => e.fits(w)).map((w) => viewOf(e).options(w).map((o) => o.label).join())
    expect(new Set(labels).size, e.id).toBe(1)
  }
})

test('у раскладки из одной карточки (все лица) подписи вариантов одни на все строки', () => {
  for (const e of EXERCISES.filter((x) => x.asks)) {
    const v = viewOf(e)
    for (const w of [FAHREN, AUFSTEHEN, BACKEN]) {
      const labels = e.asks!(w).map((q) => v.options(w, q).map((o) => o.label).join())
      expect(new Set(labels).size, e.id).toBe(1)
      expect(v.board!.title, e.id).toBeNull()
    }
  }
})

// место верной кнопки по вопросу показа на многих показах одного слова (вопрос → номера мест)
function places(e: (typeof EXERCISES)[number], w: Parameters<(typeof EXERCISES)[number]['check']>[0]) {
  const out = new Map<string, number[]>()
  for (let k = 0; k < 60; k++) {
    let seed = k + 1
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
    const [s] = steps([{ ex: e, word: w, fresh: false }], empty(), () => false, [], rnd)
    const q = s!.cards[0]!.q ?? ''
    const opts = arrange(viewOf(e).options(w, q), s!.mix)
    const at = opts.findIndex((o) => e.check(w, o.a, s!.how))
    out.set(q, [...(out.get(q) ?? []), at])
  }
  return out
}

test('у упражнения с вопросом показа место верной кнопки не определяется вопросом: «du — всегда вторая» не работает', () => {
  // варианты — формы самого слова: перемешиваются на каждый показ; у упражнений «Фраз» (nicht или kein, Nominativ или
  // Akkusativ) кнопки — сам ответ (слева всегда Nominativ), вопрос — фраза, а не лицо: место не выдаёт, как у рода
  for (const e of EXERCISES.filter((x) => x.pos === 'phrase')) expect(e.mix, e.id).toBeFalsy()
  // кнопки одни на все слова (у Perfekt — hat, ist): место верной — по слову, а не по вопросу, как у рода
  const fixed = (e: (typeof EXERCISES)[number]) => {
    const ws = [FAHREN, LERNEN].filter((x) => e.fits(x))
    return ws.length > 1 && new Set(ws.map((w) => viewOf(e).options(w).map((o) => o.label).join())).size === 1
  }
  for (const e of EXERCISES.filter((x) => x.ask && x.pos !== 'phrase' && fixed(x))) expect(e.mix, e.id).toBeFalsy()
  for (const e of EXERCISES.filter((x) => x.ask && x.pos !== 'phrase' && !fixed(x))) {
    expect(e.mix, e.id).toBe(true)
    for (const w of [FAHREN, LERNEN].filter((x) => e.fits(x)))
      for (const [q, at] of places(e, w)) if (at.length >= 5) expect(new Set(at).size, `${e.id} ${w.lemma} ${q}`).toBeGreaterThan(1)
  }
})

test('порядок вариантов показа не меняется при перерисовке и у рода и множественного постоянный', () => {
  const opts = viewOf(conj).options(FAHREN, '2s')
  expect(arrange(opts, 0.37).map((o) => o.label)).toEqual(arrange(opts, 0.37).map((o) => o.label))
  expect(arrange(opts, 0.37).map((o) => o.label).sort()).toEqual(opts.map((o) => o.label).sort())
  // у «Слов» варианты — другие слова базы (Exercise.use): их набор и порядок — на каждый показ
  for (const e of EXERCISES.filter((x) => !x.ask && !x.use)) expect(e.mix, e.id).toBeFalsy()
})
