import { expect, test } from 'vitest'
import { grid } from './FormsTable.tsx'

test('таблица форм: до 8 знаков — ед. ч. | мн. ч., длиннее — один столбец', () => {
  expect(grid(['fahre', 'fährst', 'fährt', 'fahren', 'fahrt', 'fahren'])).toEqual([[0, 3], [1, 4], [2, 5]])
  expect(grid(['stehe auf', 'stehst auf', 'steht auf', 'stehen auf', 'steht auf', 'stehen auf'])).toEqual([[0], [1], [2], [3], [4], [5]])
  expect(grid(['hagelt'])).toEqual([[0]])
})
