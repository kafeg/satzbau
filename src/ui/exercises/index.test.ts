import { expect, test } from 'vitest'
import { EXERCISES } from '../../core/exercises/index.ts'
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
