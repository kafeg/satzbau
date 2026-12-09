import { expect, test } from 'vitest'
import { type Module, current, opener, parts, prep, reading, sectionOf, tatoeba, upTo } from './course.ts'

const mod = (n: number, items: string[], opens: string[], explains: string[][] = []): Module => ({
  id: `m${n}`, n, title: `M${n}`, goal: '', items, opens, dialog: [],
  sections: explains.map((e, i) => ({ id: `s${n}${i}`, title: '', text: '', explains: e, refs: [] })),
  steps: explains.map((_, i) => [`s${n}${i}`]),
  read: [],
})
const MODS = [mod(1, ['f:hallo', 'l:a'], ['words', 'alphabet'], [['l:a'], ['f:hallo']]), mod(2, ['n:Frau'], ['gender'], [['gender-e']])]

test('модули 1…N: элементы по порядку курса и открытые упражнения', () => {
  expect(upTo(MODS, 1)).toEqual({ items: ['f:hallo', 'l:a'], opens: new Set(['words', 'alphabet']) })
  expect(upTo(MODS, 2).items).toEqual(['f:hallo', 'l:a', 'n:Frau'])
  expect([...upTo(MODS, 2).opens]).toEqual(['words', 'alphabet', 'gender'])
})

test('выбранный модуль — в пределах курса', () => {
  expect([current(MODS, 0)?.n, current(MODS, 2)?.n, current(MODS, 9)?.n, current([], 1)]).toEqual([1, 2, 2, undefined])
})

test('кто открывает упражнение; раздел по id элемента или правила', () => {
  expect(opener(MODS, 'gender')?.n).toBe(2)
  expect(opener(MODS, 'perf')).toBeNull()
  expect(sectionOf(MODS, 'f:hallo')).toMatchObject({ module: { n: 1 }, i: 1 })
  expect(sectionOf(MODS, 'gender-e')?.module.n).toBe(2)
  expect(sectionOf(MODS, 'l:b')).toBeNull()
})

test('части модуля: разделы по steps, занятие — элементы, которые они объясняют, в порядке модуля', () => {
  const m = { ...mod(1, ['f:hallo', 'l:a', 'l:b'], ['words'], [[], ['l:b', 'l:a'], ['f:hallo']]), steps: [['s10', 's11'], ['s12']] }
  expect(parts(m).map((p) => [p.sections.map((s) => s.id), p.items])).toEqual([
    [['s10', 's11'], ['l:a', 'l:b']],
    [['s12'], ['f:hallo']],
  ])
})

test('«Почитать»: разделы read по порядку модуля, без занятия', () => {
  const m = { ...mod(1, ['f:hallo'], ['words'], [['f:hallo'], [], []]), steps: [['s10']], read: ['s11', 's12'] }
  expect([reading(m).sections.map((s) => s.id), reading(m).items]).toEqual([['s11', 's12'], []])
})

test('подготовка: буквы сеткой, слова и фразы списками по разделам в порядке частей', () => {
  const m = {
    ...mod(1, ['f:hallo', 'l:a', 't:1', 'f:danke'], ['words'], [['l:a'], ['t:1', 'f:danke'], ['f:hallo'], []]),
    steps: [['s10', 's12'], ['s11', 's13']],
  }
  const p = prep(m, (id) => id.startsWith('l:'))
  expect(p.letters).toEqual(['l:a'])
  expect(p.lists.map((l) => [l.title, l.items])).toEqual([
    ['', ['f:hallo']],
    ['', ['t:1', 'f:danke']],
  ])
})

test('ссылка на фразу Tatoeba', () => {
  expect(tatoeba('t:382123')).toBe('https://tatoeba.org/ru/sentences/show/382123')
})
