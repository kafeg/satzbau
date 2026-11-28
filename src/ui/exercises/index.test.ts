import { expect, test } from 'vitest'
import { EXERCISES } from '../../core/exercises/index.ts'
import { AUFSTEHEN, BACKEN, FAHREN, noun } from '../../core/test-words.ts'
import { VIEWS } from './index.ts'

test('у каждого упражнения есть экран, и лишних экранов нет', () => {
  expect(Object.keys(VIEWS).sort()).toEqual(EXERCISES.map((e) => e.id).sort())
})

test('у подачи упражнения есть данные экрана: во фразе — phrase, раскладка — board', () => {
  for (const e of EXERCISES) {
    expect(!!VIEWS[e.id]!.phrase, e.id).toBe(e.hows.includes('phrase'))
    expect(!!VIEWS[e.id]!.board, e.id).toBe(e.hows.includes('board'))
  }
})

test('у раскладки из слов варианты одни на все слова: Lesson берёт их у первой строки', () => {
  const words = [noun('Tisch'), noun('Lampe', ['f']), noun('Haus', ['n']), noun('Kilo', ['n', 'm']), noun('Meinungsverschiedenheit', ['f'])]
  for (const e of EXERCISES.filter((x) => x.hows.includes('board') && !x.asks)) {
    const labels = words.filter((w) => e.fits(w)).map((w) => VIEWS[e.id]!.options(w).map((o) => o.label).join())
    expect(new Set(labels).size, e.id).toBe(1)
  }
})

test('у раскладки из одной карточки (все лица) подписи вариантов одни на все строки', () => {
  for (const e of EXERCISES.filter((x) => x.asks)) {
    const v = VIEWS[e.id]!
    for (const w of [FAHREN, AUFSTEHEN, BACKEN]) {
      const labels = e.asks!(w).map((q) => v.options(w, q).map((o) => o.label).join())
      expect(new Set(labels).size, e.id).toBe(1)
      expect(v.board!.title, e.id).toBeNull()
    }
  }
})
