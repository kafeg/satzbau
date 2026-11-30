import { expect, test } from 'vitest'
import { noun } from './test-words.ts'
import { around, bare, gapOf, misses, same, spoken, when } from './text.ts'

test('пример делится на слово целиком, по номеру вхождения', () => {
  expect(around('Die Bank und die Bankkarte.', 'Bank', 0)).toEqual(['Die ', 'Bank', ' und die Bankkarte.'])
  expect(around('Bank, Bank!', 'Bank', 1)).toEqual(['Bank, ', 'Bank', '!'])
  expect(around('Nichts hier.', 'Bank', 0)).toEqual(['Nichts hier.', '', ''])
})

test('когда повтор — по-русски', () => {
  expect([0, 1, 2, 5, 11, 21, 22].map(when)).toEqual([
    'сегодня', 'завтра', 'через 2 дня', 'через 5 дней', 'через 11 дней', 'через 21 день', 'через 22 дня',
  ])
})

test('формы для озвучки: с множественным и без, первый род; форма множественного — первая или показанная', () => {
  expect(spoken(noun('Tisch', ['m'], { plural: ['Tische'] }))).toBe('der Tisch, die Tische')
  expect(spoken(noun('Milch', ['f']))).toBe('die Milch')
  const joghurt = noun('Joghurt', ['m', 'n'], { plural: ['Joghurts', 'Joghurt'] })
  expect(spoken(joghurt)).toBe('der Joghurt, die Joghurts')
  expect(spoken(joghurt, 'Joghurt')).toBe('der Joghurt, die Joghurt')
})

test('письмо: без регистра и лишних пробелов, ae = ä, ss = ß; обе стороны к одному виду', () => {
  expect(same('faehrst', 'fährst')).toBe(true)
  expect(same('  BUECHER ', 'Bücher')).toBe(true)
  expect(same('heisst', 'heißt')).toBe(true)
  expect(same('stehst   auf', 'stehst auf')).toBe(true)
  expect(same('neue', 'neue')).toBe(true)
  expect(same('fahrst', 'fährst')).toBe(false)
  expect(same('Bucher', 'Bücher')).toBe(false)
})

test('письмо: подчёркнуты буквы верного, которых нет в написанном', () => {
  expect(misses('fahrst', 'fährst')).toEqual([1])
  expect(misses('fahrt', 'fährst')).toEqual([1, 4])
  expect(misses('Museums', 'Museen')).toEqual([4, 5])
  expect(misses('Bücher', 'Bücher')).toEqual([])
})

test('голосом: без знаков; во фразе — слово на месте пропуска, если слов столько же, сколько во фразе', () => {
  expect(bare('Du fährst.')).toBe('Du fährst')
  expect(bare('„Fahre, fährst!“')).toBe('Fahre fährst')
  expect(bare('Meine Damen und Herren… – 50 % mehr – per E-Mail')).toBe('Meine Damen und Herren 50 mehr per E-Mail')
  const gap = { text: 'lernst', nth: 0 }
  expect(gapOf('Was lernst du?', gap, 'was lernst du')).toBe('lernst')
  expect(gapOf('Was lernst du?', gap, 'Was lernt du?')).toBe('lernt')
  expect(gapOf('Was lernst du?', gap, 'lernst')).toBe('lernst')
  // соседние слова распознавание путает (wie вместо wir, 4 вместо vier) — спрашиваем форму
  expect(gapOf('Was lernst du?', gap, 'Wo lernst du')).toBe('lernst')
  expect(gapOf('Wir sind vier Männer.', { text: 'Männer', nth: 0 }, 'wie sind 4 Männer')).toBe('Männer')
  expect(gapOf('Meine Damen und Herren…', { text: 'Herren', nth: 0 }, 'meine Damen und Herren')).toBe('Herren')
  expect(gapOf('Was lernst du?', gap, 'du lernst')).toBe('du lernst')
})
