import { beforeAll, expect, test } from 'vitest'
import type { Letter } from '../types.ts'
import { alphabet, ask, letterOf, soundOf, sounds } from './alphabet.ts'

const spot = (id: string) => ({ id, de: id.slice(2), g: null, ru: '', at: 0, len: 1 })
const letter = (lemma: string, graph: string, sound: string | null, near: string[], n: number): Letter => ({
  id: `l:${lemma}`,
  pos: 'letter',
  lemma,
  graph,
  glyph: lemma === graph ? graph.toUpperCase() : null,
  name: null,
  nameIpa: null,
  sound,
  ipa: null,
  when: null,
  near,
  like: [],
  words: sound ? [spot('n:Hund'), spot('n:Land'), spot('n:Geld')] : [],
  total: 10,
  ok: 10,
  n,
  ru: null,
  level: 'A1',
  freq: null,
  skip: {},
})
const D = letter('d', 'd', 'д', ['t', 'b', 'g'], 0)
const END = letter('-d', 'd', 'т', ['b', 'g', 's'], 1)
const B = letter('b', 'b', 'б', ['d', 'g', 'f'], 2)
const G = letter('g', 'g', 'г', ['b', 'd', 'ch'], 3)
const S = letter('s', 's', 'з', ['z', 'sch', 'ch'], 4)
const C = letter('c', 'c', null, [], 5)

beforeAll(() => alphabet.use!([D, END, B, G, S, C], []))

test('буквы — по graph: запись по месту в слове пишется теми же буквами, по буквам находится сама буква', () => {
  expect(letterOf('d')?.id).toBe('l:d')
  expect(alphabet.check(END, 'n:Hund|d', 'listen')).toBe(true)
  expect(alphabet.check(END, 'n:Hund|-d', 'listen')).toBe(false)
})

test('«как читается»: верный звук, звуки тех же букв в другом месте, потом near; без повторов', () => {
  expect(sounds(END)).toEqual(['т', 'д', 'б', 'г'])
  expect(alphabet.check(END, 'n:Hund|т', 'word')).toBe(true)
  expect(alphabet.check(END, 'n:Hund|д', 'word')).toBe(false)
  // разбор: у нажатого звука — своё правило тех же букв
  expect(soundOf(END, 'д')?.id).toBe('l:d')
  expect(soundOf(END, 'б')).toBeUndefined()
})

test('«как читается» — только у записи со звуком; вопрос — слово записи, не название', () => {
  expect(alphabet.has!(C, 'word')).toBe(false)
  expect(alphabet.has!(C, 'listen')).toBe(true)
  for (let r = 0; r < 1; r += 0.1) expect(ask(D, { ok: 1, given: 'name|D' }, r, undefined, 'word')).not.toBe('name')
})
