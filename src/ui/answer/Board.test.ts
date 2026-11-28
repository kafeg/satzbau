import { expect, test } from 'vitest'
import { freeTexts, nextRow, twoFloors } from './Board.tsx'
import { fitLen } from './fit.ts'

test('выделение после ответа — к следующей пустой по кругу; пустых нет — раскладка отвечена', () => {
  expect(nextRow([0, null, null], 0)).toBe(1)
  // переответ в заполненной строке 0, пустая — дальше по кругу
  expect(nextRow([1, 2, null, 0], 0)).toBe(2)
  // ответ в последней строке, пустая — в начале
  expect(nextRow([null, 1, 2], 2)).toBe(0)
  expect(nextRow([0, 1, 2], 2)).toBeNull()
  expect(nextRow([0, 1, 2], 0)).toBeNull()
})

test('два этажа — только у ответа после строки и если форма длиннее 12 знаков', () => {
  expect(twoFloors('after', 'arbeitet zusammen', 'arbeitest zusammen')).toBe(true)
  expect(twoFloors('after', 'fahrt', 'fährst')).toBe(false)
  expect(twoFloors('after', 'benachrichtigt', 'fahre')).toBe(true)
  expect(twoFloors('before', 'Meinungsverschiedenheit', 'der')).toBe(false)
})

test('шрифт строк — по самому длинному тексту свободной колонки: слова у before, ответы у after', () => {
  const rows = ['Tisch', 'Meinungsverschiedenheit']
  expect(fitLen(freeTexts('before', rows, ['der', 'die', 'das']))).toBe(23)
  expect(fitLen(freeTexts('after', ['ich', 'du'], ['fahre', 'fährst']))).toBe(6)
  expect(fitLen([])).toBe(1)
})
