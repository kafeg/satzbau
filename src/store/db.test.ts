// По настоящей базе: сначала `npm run data` (tools/build.py).
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import initSqlJs from 'sql.js'
import { beforeAll, expect, test } from 'vitest'
import { gender } from '../core/exercises/gender.ts'
import { EXERCISES } from '../core/exercises/index.ts'
import { parse, plural, typeLabel } from '../core/exercises/plural.ts'
import { pool } from '../core/pool.ts'
import { around } from '../core/text.ts'
import { LEVELS } from '../core/types.ts'
import { type Data, open } from './db.ts'

let data: Data

beforeAll(async () => {
  const SQL = await initSqlJs()
  data = open(new SQL.Database(gunzipSync(readFileSync('build/satzbau.sqlite.gz'))))
})

test('в базе есть источники, а версии нет: база меняется только с данными', () => {
  expect(data.meta.version).toBeUndefined()
  expect(data.meta.attribution).toContain('Tatoeba')
})

test('пул уровня вложен в следующий; порядок — уровень, потом частотность', () => {
  const [a1, a2, b1] = LEVELS.map((l) => pool(data.nouns, l))
  expect(a1!.length).toBeGreaterThan(500)
  expect(a1!.length).toBeLessThan(a2!.length)
  expect(a2!.length).toBeLessThan(b1!.length)
  expect(b1!.slice(0, a1!.length)).toEqual(a1)
  const ranks = a1!.map((w) => w.freq ?? Infinity)
  expect(ranks).toEqual([...ranks].sort((x, y) => x - y))
})

test('темы: каждое слово курса хотя бы в одной, пул темы — в её порядке', () => {
  expect(data.themes).toHaveLength(31)
  const inThemes = new Set(data.themes.flatMap((t) => t.words))
  expect(data.nouns.filter((w) => !inThemes.has(w.id))).toEqual([])
  const health = data.themes.find((t) => t.id === 'health')!
  const a1 = pool(data.nouns, 'A1', health)
  expect(a1.length).toBeGreaterThan(20)
  const at = a1.map((w) => health.words.indexOf(w.id))
  expect(at).toEqual([...at].sort((x, y) => x - y))
})

test('род: у каждого слова пула род есть, только множественного нет', () => {
  const fit = data.nouns.filter(gender.fits)
  expect(fit.length).toBeGreaterThan(2000)
  expect(fit.every((w) => w.gender.length > 0 && w.gender.every((g) => ['m', 'f', 'n'].includes(g)))).toBe(true)
  expect(fit.find((w) => w.lemma === 'Shorts')).toBeUndefined()
})

test('в каждом примере подсвечивается именно слово', () => {
  const miss: string[] = []
  let n = 0
  for (const w of data.nouns) {
    const ex = data.example(w.id, 'sg')
    if (!ex) continue
    n++
    if (around(ex.de, ex.word, ex.nth)[1] !== ex.word) miss.push(`${w.id}: ${ex.de}`)
  }
  expect(n).toBeGreaterThan(1500)
  expect(miss).toEqual([])
})

test('множественное: почти все формы в пяти типах; пример — со словом во множественном', () => {
  const fit = data.nouns.filter(plural.fits)
  expect(fit.length).toBeGreaterThan(1900)
  let n = 0
  for (const w of fit) {
    const ex = data.example(w.id, 'pl')
    if (!ex) continue
    n++
    expect(around(ex.de, ex.word, ex.nth)[1]).toBe(ex.word)
  }
  expect(n).toBeGreaterThan(500)
})

test('пример к роду — со словом в единственном числе: Lampe — не «Lampen»', () => {
  expect(data.example('n:Lampe', 'sg')?.word).toBe('Lampe')
})

test('фраза для пропуска: в начале артикль рода, дальше слово, пропуск и слово находятся в тексте', () => {
  let n = 0
  for (const w of data.nouns.filter(gender.fits)) {
    const c = data.cloze(w.id, 'gender')
    if (!c) continue
    n++
    expect(c.gap.text.toLowerCase()).toBe({ m: 'der', f: 'die', n: 'das' }[w.gender[0]!])
    expect(around(c.de, c.gap.text, c.gap.nth)[1]).toBe(c.gap.text)
    expect(around(c.de, c.word!.text, c.word!.nth)[1]).toBe(w.lemma)
  }
  expect(n).toBeGreaterThan(800)
  expect(data.cloze('n:Rechnung', 'gender')?.de).toBe('Die Rechnung bitte.')
})

test('фраза для пропуска множественного: пропуск — форма слова из plural, само слово больше не встречается', () => {
  let n = 0
  for (const w of data.nouns.filter(plural.fits)) {
    const c = data.cloze(w.id, 'plural')
    if (!c) continue
    n++
    expect(w.plural).toContain(c.gap.text)
    expect(c.word).toBeNull()
    expect(around(c.de, c.gap.text, c.gap.nth)[1]).toBe(c.gap.text)
  }
  expect(n).toBeGreaterThan(1000)
})

test('подсказки рода: у большинства слов, согласованы с родом, у каждой — два источника', () => {
  const fit = data.nouns.filter(gender.fits)
  let n = 0
  for (const w of fit) {
    const h = data.hint(w.id, 'gender')
    if (!h) continue
    n++
    expect(h.sources.length).toBeGreaterThanOrEqual(2)
    expect(h.share).toBeGreaterThan(0)
    // верная подсказка предсказывает род слова; исключение — другой род; у сложного слова род берётся от части
    if (h.head) expect(h.ok).toBe(true)
    else expect(h.value === w.gender[0]).toBe(h.ok)
  }
  expect(n).toBeGreaterThan(1300)
  expect(data.hint('n:Zeitung', 'gender')).toMatchObject({ text: '-ung → die', ok: true })
  expect(data.hint('n:Haltestelle', 'gender')).toMatchObject({ head: 'Stelle', ok: true })
  expect(data.hint('n:Auge', 'gender')).toMatchObject({ text: '-e → die', ok: false })
  expect(data.hint('n:Zeitung', 'plural')).toMatchObject({ text: '-ung → -(e)n', ok: true })
  expect(data.hint('n:Kinderzimmer', 'plural')).toMatchObject({ head: 'Zimmer', ok: true })
})

test('тип множественного в подсказке совпадает с типом первой формы: разбор в tools/hints.py и в ядре один', () => {
  const off: string[] = []
  let n = 0
  for (const w of data.nouns.filter(plural.fits)) {
    const h = data.hint(w.id, 'plural')
    if (!h?.ok || h.head) continue
    n++
    const t = typeLabel(parse(w.lemma, w.plural[0]!)!)
    if (h.value !== t) off.push(`${w.lemma}: ${h.value} ≠ ${t}`)
  }
  expect(n).toBeGreaterThan(700)
  expect(off).toEqual([])
})

test('глагол читается тем же путём, что существительное, а род и множественное его не берут', () => {
  const verbs = data.words.filter((w) => w.pos === 'verb')
  expect(verbs.length).toBeGreaterThan(700)
  const fahren = data.words.find((w) => w.id === 'v:fahren')
  expect(fahren).toMatchObject({ pos: 'verb', lemma: 'fahren', level: 'A1', sep: false, aux: ['sein', 'haben'] })
  if (fahren?.pos !== 'verb') throw new Error('v:fahren')
  expect(fahren.pres.map((xs) => xs[0])).toEqual(['fahre', 'fährst', 'fährt', 'fahren', 'fahrt', 'fahren'])
  expect(data.words.find((w) => w.id === 'v:aufstehen')).toMatchObject({ sep: true, pp: ['aufgestanden'] })
  // nouns — те же слова, что words с pos noun: второго пути чтения нет
  expect(data.nouns).toEqual(data.words.filter((w) => w.pos === 'noun'))
  for (const ex of EXERCISES) expect(verbs.filter(ex.fits)).toEqual([])
})
