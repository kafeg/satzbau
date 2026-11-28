import { expect, test } from 'vitest'
import { EXERCISES } from '../../core/exercises/index.ts'
import { noun } from '../../core/test-words.ts'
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

test('у раскладки варианты одни на все слова: Lesson берёт их у первой карточки', () => {
  const words = [noun('Tisch'), noun('Lampe', ['f']), noun('Haus', ['n']), noun('Kilo', ['n', 'm']), noun('Meinungsverschiedenheit', ['f'])]
  for (const e of EXERCISES.filter((x) => x.hows.includes('board'))) {
    const labels = words.filter((w) => e.fits(w)).map((w) => VIEWS[e.id]!.options(w).map((o) => o.label).join())
    expect(new Set(labels).size, e.id).toBe(1)
  }
})
