import { expect, test } from 'vitest'
import { typeLabel, typesFor } from '../../core/exercises/plural.ts'
import { layout } from './Choices.tsx'

test('столбцы по самому длинному варианту: до 8 знаков — 3, до 12 — 2, длиннее — 1', () => {
  expect(layout(['der', 'die', 'das'])).toEqual({ cols: 3, small: false })
  expect(layout(['nicht', 'kein'])).toEqual({ cols: 2, small: false })
  expect(layout(['fahre', 'fährst', 'fährt', 'fahren', 'fahrt']).cols).toBe(3)
  expect(layout(['lade herunter', 'lädst herunter', 'lädt herunter']).cols).toBe(1)
  expect(layout(['bin', 'bist', 'ist', 'benachrichtig']).cols).toBe(1)
  expect(layout(['erkläre', 'erklärst', 'erklärt', 'erklären', 'erklärt']).cols).toBe(3)
  expect(layout(['zahle', 'zahlst', 'zahlt', 'zahlen', 'bezahle mit']).cols).toBe(2)
})

test('четыре варианта — 2×2, а не 3 + 1', () => {
  expect(layout(['stehe auf', 'stehst auf', 'steht auf', 'stehen auf']).cols).toBe(2)
  expect(layout(['lerne', 'lernst', 'lernt', 'lernen']).cols).toBe(2)
})

test('множественное: 8 типов + kein Pl. = 3×3, без a, o, u — 5 + kein Pl. = 3×2; kein Pl. последней', () => {
  const zug = typesFor('Zug').map(typeLabel)
  const kind = typesFor('Kind').map(typeLabel)
  expect([zug.length, kind.length]).toEqual([9, 6])
  expect(zug.at(-1)).toBe('kein Pl.')
  expect(layout(zug)).toEqual({ cols: 3, small: true })
  expect(layout(kind)).toEqual({ cols: 3, small: true })
})
