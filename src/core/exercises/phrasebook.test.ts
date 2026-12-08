import { beforeAll, expect, test } from 'vitest'
import type { Phrase } from '../types.ts'
import { others, phrasebook, read, right, use } from './phrasebook.ts'

const phrase = (id: string, lemma: string, ru: string, n = 0): Phrase => ({
  id,
  pos: 'phrase',
  lemma,
  ru,
  ipa: null,
  n,
  level: 'A1',
  freq: null,
  skip: {},
})
const heisse = phrase('t:1', 'Ich heiße Tom.', 'Меня зовут Том.')
const name = phrase('t:2', 'Mein Name ist Tom.', 'Меня зовут Том.')
const du = phrase('t:3', 'Wie heißt du?', 'Как тебя зовут?')
const sie = phrase('t:4', 'Wie heißen Sie?', 'Как Вас зовут?')
const dir = phrase('t:5', 'Wie geht es dir?', 'Как дела?')
const ent = phrase('t:6', 'Entschuldigung!', 'Извините!')
const ALL = [heisse, name, du, sie, dir, ent]

beforeAll(() => use(ALL))

test('варианты — три фразы с другим переводом: Ich heiße Tom. и Mein Name ist Tom. вместе не встают', () => {
  for (let r = 0; r < 1; r += 0.05) {
    const xs = others(heisse, r)
    expect(xs).toHaveLength(3)
    expect(xs.map((x) => x.id)).not.toContain('t:2')
  }
})

test('письмом: без знаков препинания, регистра и умлаутов; фраза того же перевода — верно, другая фраза курса — её id', () => {
  expect(read(heisse, 'ich heisse tom')).toBe('t:1')
  expect(read(du, 'Wie heißt du')).toBe('t:3')
  expect(read(heisse, 'Mein Name ist Tom')).toBe('t:2')
  expect(right(heisse, read(heisse, 'Mein Name ist Tom'))).toBe(true)
  expect(right(du, read(du, 'Wie heißen Sie?'))).toBe(false)
  expect(read(du, 'Wie heißt er?')).toBe('Wie heißt er?')
  expect(phrasebook.check(du, 'Wie heißt er?', 'ru+write')).toBe(false)
})

test('только фразы; порядок новых — по курсу', () => {
  expect(ALL.every((w) => phrasebook.fits(w))).toBe(true)
  expect(phrasebook.order!(phrase('t:9', 'x', 'y', 7))).toBe(7)
})
