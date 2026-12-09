// По настоящей базе: сначала `npm run data` (tools/build.py).
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import initSqlJs from 'sql.js'
import { beforeAll, expect, test } from 'vitest'
import { conj } from '../core/exercises/conj.ts'
import { gender } from '../core/exercises/gender.ts'
import { IMP, imp } from '../core/exercises/imp.ts'
import { EXERCISES } from '../core/exercises/index.ts'
import { counter, perf, pps } from '../core/exercises/perf.ts'
import { pret } from '../core/exercises/pret.ts'
import { parse, plural, typeLabel } from '../core/exercises/plural.ts'
import { answerOf } from '../core/asked.ts'
import { sectionOf } from '../core/course.ts'
import { formsOf, near, num } from '../core/exercises/num.ts'
import { others, words } from '../core/exercises/words.ts'
import { pool } from '../core/pool.ts'
import { around } from '../core/text.ts'
import { type Cell, LEVELS, type Lexeme, type Verb, type Word, isLexeme } from '../core/types.ts'
import { PERSONS, at, gapForm, modal, persons, verbClass } from '../core/verb.ts'
import { overview } from '../core/lesson.ts'
import { empty } from '../core/srs.ts'
import { type Data, open } from './db.ts'
import { clip, parse as parseMedia } from './media.ts'
import { DEFAULTS } from '../core/settings.ts'

// доля примеров рода с артиклем рода перед словом не ниже (замер — docs/ex-gender.md): однозначным (der, das, die, eine,
// keine) и вместе с ein, kein у m и n
const MIN_ARTICLE = { one: 0.65, any: 0.75 }
let data: Data
let db: import('sql.js').Database

beforeAll(async () => {
  const SQL = await initSqlJs()
  db = new SQL.Database(gunzipSync(readFileSync('build/satzbau.sqlite.gz')))
  data = open(db)
})

test('в базе есть источники, а версии нет: база меняется только с данными', () => {
  expect(data.meta.version).toBeUndefined()
  expect(data.meta.attribution).toContain('Tatoeba')
})

// db.ts приводит строки и JSON-колонки базы к типам через as: база едет одной версией с кодом (имя с хешем, тот же
// прогон CI), поэтому форму держит этот тест на всей собранной базе, а не проверка на чтении. Ключи — ровно эти:
// новое поле tools/build.py без строки здесь — ошибка
type Is = (x: unknown) => boolean
const isStr: Is = (x) => typeof x === 'string'
const isNum: Is = (x) => typeof x === 'number' && Number.isFinite(x)
const isBool: Is = (x) => typeof x === 'boolean'
const nil = (f: Is): Is => (x) => x === null || f(x)
const one = (...xs: unknown[]): Is => (x) => xs.includes(x)
const all = (f: Is, n?: number): Is => (x) => Array.isArray(x) && (n === undefined || x.length === n) && x.every(f)
const tuple = (...fs: Is[]): Is => (x) => Array.isArray(x) && x.length === fs.length && fs.every((f, i) => f(x[i]))
const obj = (spec: Record<string, Is>): Is => (x) => bad(x, spec).length === 0
function bad(x: unknown, spec: Record<string, Is>): string[] {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return ['не объект']
  const o = x as Record<string, unknown>
  const extra = Object.keys(o).filter((k) => !(k in spec))
  return [...Object.entries(spec).filter(([k, f]) => !f(o[k])).map(([k]) => k), ...extra.map((k) => `лишнее ${k}`)]
}
const SKIP: Is = (x) => typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every(isStr)
const BASE = { id: isStr, lemma: isStr, ru: nil(isStr), level: one(...LEVELS), freq: nil(isNum), skip: SKIP }
const ITEM = { ...BASE, ru: one(null), freq: one(null), n: isNum }
const LEX = { ...BASE, ipa: nil(isStr) }
const SHAPE: Record<Word['pos'], Record<string, Is>> = {
  noun: { ...LEX, pos: isStr, gender: all(one('m', 'f', 'n')), plural: all(isStr), number: one('sg', 'pl') },
  verb: { ...LEX, pos: isStr, pres: all(all(isStr), 6), past: all(all(isStr), 6), pp: all(isStr), aux: all(one('haben', 'sein')), sep: isBool, imp: all(all(isStr), 3), refl: isBool, asked: nil(all(isStr)), preterite: isBool },
  adj: { ...LEX, pos: isStr },
  conjunction: { ...LEX, pos: isStr },
  question: { ...LEX, pos: isStr },
  formula: { ...LEX, pos: isStr },
  letter: { ...ITEM, pos: isStr, graph: isStr, glyph: nil(isStr), name: nil(isStr), nameIpa: nil(isStr), sound: nil(isStr), ipa: nil(isStr), when: nil(isStr), near: all(isStr), like: all(isStr),
    words: all(obj({ id: isStr, de: isStr, g: one('m', 'f', 'n', 'pl', null), ru: isStr, at: isNum, len: isNum })), total: isNum, ok: isNum },
  cell: { ...ITEM, pos: isStr, rule: isStr, answer: isStr, text: isStr, pairs: all(tuple(isStr, isStr)), why: all(isStr),
    frames: all(obj({ id: isStr, de: isStr, tr: isStr, gap: tuple(isNum, isNum), mark: tuple(isNum, isNum), words: all(isStr), buttons: nil(all(isStr)), right: nil(isStr), why: isNum })) },
  num: { ...ITEM, pos: isStr, text: isStr, shown: all(isNum), words: all(tuple(isNum, all(isStr))) },
  phrase: { ...ITEM, pos: isStr, ru: isStr, ipa: nil(isStr) },
}
const NTH = obj({ text: isStr, nth: isNum })

test('форма каждой записи базы — та, что обещают типы (db.ts читает через as)', () => {
  const out = data.words.flatMap((w) => bad(w, SHAPE[w.pos]).map((k) => `${w.id}: ${k}`))
  out.push(...data.themes.flatMap((t) => bad(t, { id: isStr, title: isStr, words: all(isStr) }).map((k) => `тема ${t.id}: ${k}`)))
  const each = (table: string, get: (id: string, field: string) => unknown, spec: Record<string, Is>) =>
    db.exec(`SELECT word_id, field FROM ${table}`)[0]!.values.map((r) => r.map(String)).flatMap(([id, f]) => bad(get(id!, f!), spec).map((k) => `${table} ${id} ${f}: ${k}`))
  out.push(...each('hints', data.hint, { text: isStr, value: isStr, share: isNum, n: isNum, ok: isBool, head: nil(isStr), sources: all(obj({ url: isStr, at: isStr })) }))
  out.push(...each('examples', data.example, { de: isStr, tr: isStr, word: isStr, nth: isNum, also: (x) => x === undefined || NTH(x) }))
  out.push(...each('clozes', data.cloze, { de: isStr, tr: isStr, gap: NTH, word: nil(NTH) }))
  const REF = obj({ url: isStr, label: isStr, license: isStr })
  const TABLE: Is = (x) => obj({ kind: one('letters'), ids: all(isStr) })(x) || obj({ kind: one('gloss', 'rules', 'phrases'), rows: all(all(isStr)) })(x)
  const MODULE = { id: isStr, n: isNum, title: isStr, goal: isStr, items: all(isStr), opens: all(isStr),
    dialog: all(obj({ title: isStr, lead: (x) => x === undefined || isStr(x), audio: (x) => x === undefined || isStr(x), refs: all(REF),
      lines: all(obj({ who: isStr, de: isStr, ru: isStr, id: (x) => x === undefined || isStr(x) })) })),
    sections: all(obj({ id: isStr, title: isStr, text: isStr, table: (x) => x === undefined || TABLE(x), note: (x) => x === undefined || isStr(x), explains: all(isStr), refs: all(REF) })),
    steps: all(all(isStr)), read: all(isStr) }
  out.push(...data.modules.flatMap((m) => bad(m, MODULE).map((k) => `модуль ${m.id}: ${k}`)))
  expect(out.slice(0, 20)).toEqual([])
})

test('модули: элементы — записи базы, по разу на курс; упражнения — из реестра; раздел у элемента один; звук сцены есть', () => {
  expect(data.modules.map((m) => m.n)).toEqual(data.modules.map((_, i) => i + 1))
  const ids = new Set(data.words.map((w) => w.id))
  const items = data.modules.flatMap((m) => m.items)
  expect(items.filter((i) => !ids.has(i))).toEqual([])
  expect(items.length).toBe(new Set(items).size)
  const exs = new Set(EXERCISES.map((e) => e.id))
  expect(data.modules.flatMap((m) => m.opens).filter((x) => !exs.has(x))).toEqual([])
  for (const m of data.modules)
    for (const s of m.sections) {
      expect(s.explains.filter((x) => !ids.has(x) || sectionOf(data.modules, x)?.section !== s), s.id).toEqual([])
      const t = s.table
      if (t?.kind === 'letters') expect(t.ids.filter((x) => !ids.has(x))).toEqual([])
      if (t?.kind === 'gloss') expect(t.rows.map((r) => r[0]!).filter((x) => !ids.has(x))).toEqual([])
      expect(s.refs.length, s.id).toBeGreaterThan(0)
    }
  const audio = data.modules.flatMap((m) => m.dialog.flatMap((d) => (d.audio ? [d.audio] : [])))
  expect(audio.filter((a) => !existsSync(`public/audio/${a}`))).toEqual([])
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

test('темы: каждое слово курса (любой части речи) хотя бы в одной, пул темы — в её порядке; буквы и числа тема не трогает', () => {
  expect(data.themes).toHaveLength(34)
  const inThemes = new Set(data.themes.flatMap((t) => t.words))
  expect(data.words.filter((w) => isLexeme(w) && !inThemes.has(w.id))).toEqual([])
  const travel = data.themes.find((t) => t.id === 'transport')!
  const mine = pool(data.words, 'A1', travel)
  expect(mine.some((w) => w.id === 'v:fahren')).toBe(true)
  expect(mine.some((w) => w.id === 'v:haben')).toBe(false)
  expect(mine.filter((w) => !isLexeme(w))).toHaveLength(pool(data.words, 'A1').filter((w) => !isLexeme(w)).length)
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

test('множественное, которого в речи почти нет, не спрашиваем: Musik, Polizei — нет; Zimmer, Garten — да', () => {
  const noun = (id: string) => data.nouns.find((w) => w.id === id)!
  for (const id of ['n:Musik', 'n:Polizei', 'n:Milch']) expect(plural.fits(noun(id)), id).toBe(false)
  for (const id of ['n:Zimmer', 'n:Garten', 'n:Abend']) expect(plural.fits(noun(id)), id).toBe(true)
  expect(noun('n:Musik').skip['plural']).toMatch(/в речи почти нет/)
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

// артикль перед словом примера, который выдаёт род (tools/lib/examples.py): однозначно и ein, kein у m и n
const SHOWS: Record<string, string[]> = { m: ['der'], f: ['die', 'eine', 'keine'], n: ['das'] }
const EIN: Record<string, string[]> = { m: ['ein', 'kein'], f: [], n: ['ein', 'kein'] }
const before = (de: string, word: string, nth: number) => around(de, word, nth)[0].trim().split(/\s+/).at(-1)?.toLowerCase() ?? ''

test('пример к роду — чаще всего с артиклем рода перед словом', () => {
  const ws = data.nouns.filter((w) => gender.fits(w) && w.gender.length === 1)
  const shown = ws.map((w) => [w, data.example(w.id, 'sg')] as const).filter(([, e]) => e)
  const art = ([w, e]: (typeof shown)[number]) => before(e!.de, e!.word, e!.nth) && [SHOWS, EIN].findIndex((x) => x[w.gender[0]!]!.includes(before(e!.de, e!.word, e!.nth)))
  const one = shown.filter((x) => art(x) === 0).length
  const any = shown.filter((x) => art(x) === 0 || art(x) === 1).length
  // было 37,6 % вместе с ein, kein: «Ich will Geld», «Ein Jahr Garantie»
  expect(one / shown.length).toBeGreaterThan(MIN_ARTICLE.one)
  expect(any / shown.length).toBeGreaterThan(MIN_ARTICLE.any)
})

test('пример существительного — не глагол в начале фразы: «Bitte beruhige dich» не пример к die Bitte', () => {
  const verbs = new Set(courseVerbs().flatMap((v) => [v.lemma, ...v.pres.flat(), ...v.imp.flat(), ...v.past.flat(), ...v.pp].map((x) => x.split(' ')[0]!.toLowerCase())))
  const bad: string[] = []
  for (const w of data.nouns)
    for (const f of ['sg', 'pl']) {
      const e = data.example(w.id, f)
      const head = e && around(e.de, e.word, e.nth)[0].trim()
      if (e && (head === '' || /[.,!?;:–]$/.test(head!)) && verbs.has(e.word.toLowerCase())) bad.push(`${w.id}: ${e.de}`)
    }
  expect(bad).toEqual([])
})

test('haben, sein, werden: пример и фраза для пропуска — в своём значении, без Partizip II и Infinitiv', () => {
  const q = (table: string) =>
    db.exec(`SELECT x.word_id, s.de FROM ${table} x JOIN sentences s ON s.n = x.sentence JOIN tokens t ON t.sentence = s.n
      JOIN morphs m ON m.n = t.morph WHERE x.word_id IN ('v:haben', 'v:sein', 'v:werden')
      AND (m.morph LIKE '%VerbForm=Part%' OR m.morph LIKE '%VerbForm=Inf%') AND coalesce(t.word_id, '') <> x.word_id`)[0]?.values ?? []
  expect(q('examples')).toEqual([])
  expect(q('clozes')).toEqual([])
  expect(data.example('v:werden', 'pres:2s')).not.toBeNull()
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

test('тип множественного в подсказке совпадает с типом первой формы: разбор в tools/lib/hints.py и в ядре один', () => {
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
  for (const ex of EXERCISES.filter((e) => e.pos === 'noun')) expect(verbs.filter(ex.fits)).toEqual([])
  expect(data.nouns.filter(conj.fits)).toEqual([])
})

test('прилагательное читается тем же путём и входит через «Слова»; другие упражнения его не берут', () => {
  const adjs = data.words.filter((w) => w.pos === 'adj')
  expect(adjs.length).toBeGreaterThan(400)
  expect(data.words.find((w) => w.id === 'a:gut')).toMatchObject({ pos: 'adj', lemma: 'gut', level: 'A1', ru: 'хороший' })
  for (const ex of EXERCISES.filter((e) => e.id !== words.id)) expect(adjs.filter(ex.fits)).toEqual([])
  const fit = adjs.filter(words.fits)
  expect(fit.length).toBeGreaterThan(400)
  // пример — фраза с прилагательным в любой форме, и сказуемым (spaCy: ADV со степенью, tools/lib/parts/adjs.py)
  const ex = fit.filter((w) => data.example(w.id, 'adj'))
  expect(ex.length / fit.length).toBeGreaterThan(0.9)
  expect(data.example('a:gut', 'adj')).not.toBeNull()
})

test('союзы и вопросительные слова — тем же путём, входят через «Слова», у каждого пример; варианты — той же части речи', () => {
  for (const [pos, min] of [['conjunction', 16], ['question', 14]] as const) {
    const ws = data.words.filter((w) => w.pos === pos)
    expect(ws.length).toBeGreaterThanOrEqual(min)
    for (const ex of EXERCISES.filter((e) => e.id !== words.id)) expect(ws.filter(ex.fits)).toEqual([])
    expect(ws.filter(words.fits)).toEqual(ws)
    // пример — фраза, где токен привязан к этой записи (tools/lib/examples.py); у вопросительного — сам вопрос
    for (const w of ws) expect(data.example(w.id, pos), w.id).not.toBeNull()
  }
  expect(data.words.find((w) => w.id === 'c:weil')).toMatchObject({ pos: 'conjunction', level: 'A1', ru: 'потому что' })
  expect(data.words.find((w) => w.id === 'q:wo')).toMatchObject({ pos: 'question', level: 'A1', ru: 'где' })
  words.use?.(data.words, data.themes)
  expect(new Set(others(data.words.find((w) => w.id === 'q:wo') as Lexeme, 0).map((x) => x.pos))).toEqual(new Set(['question']))
})

test('обороты — из нескольких слов тоже: входят через «Слова», пример — слова подряд, первое и последнее выделены', () => {
  const ws = data.words.filter((w) => w.pos === 'formula')
  expect(ws.length).toBeGreaterThanOrEqual(13)
  for (const ex of EXERCISES.filter((e) => e.id !== words.id)) expect(ws.filter(ex.fits)).toEqual([])
  expect(ws.filter(words.fits)).toEqual(ws)
  for (const w of ws) expect(data.example(w.id, 'formula'), w.id).not.toBeNull()
  expect(data.words.find((w) => w.id === 'f:guten Tag')).toMatchObject({ lemma: 'guten Tag', level: 'A1', ru: 'добрый день' })
  expect(data.example('f:guten Tag', 'formula')).toMatchObject({ word: 'guten', also: { text: 'Tag' } })
  // danke во фразе — оборот, а не глагол danken (ich danke dir)
  expect(data.example('f:danke', 'formula')).toMatchObject({ word: 'Danke' })
})

const courseVerbs = () => data.words.filter((w): w is Verb => w.pos === 'verb')

test('класс глагола в ядре — тот же, что verb_class в tools/lib/checks/verbs.py, на всех глаголах курса', () => {
  const py = new Map(db.exec("SELECT id, vclass FROM words WHERE pos = 'verb' AND level IS NOT NULL")[0]!.values.map(([i, c]) => [i, c]))
  const off: string[] = []
  for (const w of courseVerbs()) {
    const c = verbClass(w)
    const ts = [c.cls, ...(c.vowel ? ['vowel'] : [])].sort().join(' ')
    if (ts !== py.get(w.id)) off.push(`${w.id}: ${ts} ≠ ${String(py.get(w.id))}`)
  }
  expect(courseVerbs().length).toBeGreaterThan(1500)
  expect(off).toEqual([])
})

const verb = (id: string) => data.words.find((w) => w.id === id) as Verb

test('спряжение: все глаголы курса с формами; возвратные — винительные по фразам; безличные — только 3 л.', () => {
  const fit = courseVerbs().filter(conj.fits)
  expect(fit.length).toBeGreaterThan(1500)
  expect(verb('v:freuen')).toMatchObject({ refl: true, asked: null })
  expect(verb('v:fahren').refl).toBe(false)
  // дательное возвратное (ich höre mir das an) — не «ich höre mich an»
  expect(verb('v:anhören').refl).toBe(false)
  expect(verb('v:freinehmen').refl).toBe(false)
  // безличные: es ereignet sich, es lohnt sich, es regnet — «ich …?» не спрашиваем
  expect(persons(verb('v:ereignen'))).toEqual(['3s', '3p'])
  expect(persons(verb('v:lohnen'))).toEqual(['3s', '3p'])
  expect(persons(verb('v:regnen'))).toEqual(['3s'])
  expect(persons(verb('v:hageln')).every((p) => p[0] === '3')).toBe(true)
  expect(persons(verb('v:fahren'))).toHaveLength(6)
})

test('порядок новых глаголов у «Слов»: частые сильные — в первых уроках, а не после всех слабых', () => {
  const fresh = overview(pool(data.words, 'A1'), data.words, [words], empty(), Date.now(), DEFAULTS.perDay).fresh.filter((c) => c.word.pos === 'verb').map((c) => c.word.lemma)
  expect(fresh.slice(0, 2)).toEqual(['sein', 'haben'])
  expect(fresh.indexOf('fahren')).toBeLessThan(45)
  expect(fresh.indexOf('essen')).toBeLessThan(75)
  expect(fresh.indexOf('sprechen')).toBeLessThan(75)
})

test('фраза для пропуска по лицу: пропуск — форма этого лица (у отделяемого — основа), местоимение рядом', () => {
  const pron: Record<string, string[]> = { '1s': ['ich'], '2s': ['du'], '3s': ['er', 'es', 'man'], '1p': ['wir'], '2p': ['ihr'], '3p': ['Sie'] }
  let n = 0
  for (const w of courseVerbs().filter(conj.fits)) {
    for (const p of PERSONS) {
      const c = data.cloze(w.id, `pres:${p}`)
      if (!c) continue
      n++
      const f = c.gap.text
      expect(w.pres[at(p)]!.map((x) => gapForm(w, x).toLowerCase()), w.id).toContain(f.toLowerCase())
      // подчёркнута вторая часть рамки: у отделяемого — всегда приставка после пропуска, у модального — инфинитив, если есть
      if (w.sep) expect(c.word?.text, `${w.id} ${p}: ${c.de}`).toBe(w.pres[at(p)]![0]!.split(' ').slice(1).join(' '))
      else if (!modal(w)) expect(c.word).toBeNull()
      const [a, , b] = around(c.de, f, c.gap.nth)
      const near = [a.trim().split(/\s+/).pop(), b.trim().split(/[\s,.!?]+/)[0]].map((x) => x && (x === 'Sie' ? x : x.toLowerCase()))
      expect(near.some((x) => x && pron[p]!.includes(x)), `${w.id} ${p}: ${c.de}`).toBe(true)
    }
  }
  expect(n).toBeGreaterThan(2000)
  expect(data.cloze('v:fahren', 'pres:2s')).not.toBeNull()
  expect(data.cloze('v:aufstehen', 'pres:2s')).toMatchObject({ gap: { text: 'stehst' }, word: { text: 'auf' } })
  // у модального подчёркнут инфинитив в конце фразы
  const must = data.cloze('v:müssen', 'pres:2s')
  expect(must?.word?.text).toBe(must?.de.split(/[\s,.!?]+/).filter(Boolean).pop())
})

test('фраза для пропуска Imperativ: пропуск — глагол этого лица первым в предложении, у Sie за ним Sie, у отделяемого — приставка', () => {
  let n = 0
  for (const w of courseVerbs().filter(imp.fits)) {
    for (const p of IMP) {
      const c = data.cloze(w.id, `imp:${p}`)
      if (!c) continue
      n++
      expect(w.imp[IMP.indexOf(p)]!.map((x) => x.split(' ')[0]!.toLowerCase()), `${w.id} ${p}: ${c.de}`).toContain(c.gap.text.toLowerCase())
      const [a, , b] = around(c.de, c.gap.text, c.gap.nth)
      const head = a.replace(/[„“"«»–-]\s*$/, '').trim()
      expect(head === '' || /([.!?:;]|bitte)$/i.test(head), `${w.id} ${p}: ${c.de}`).toBe(true)
      expect(c.de.trim().endsWith('?'), c.de).toBe(false)
      if (p === 'Sie') expect(b.trim().split(/[\s,.!?]+/)[0], c.de).toBe('Sie')
      if (w.sep) expect(c.word?.text, `${w.id} ${p}: ${c.de}`).toBe(w.imp[0]![0]!.split(' ').slice(1).join(' '))
      else expect(c.word).toBeNull()
    }
  }
  expect(n).toBeGreaterThan(1000)
  expect(data.cloze('v:aufstehen', 'imp:ihr')).toMatchObject({ gap: { text: 'Steht' }, word: { text: 'auf' } })
  expect(data.example('v:geben', 'imp:du')?.word.toLowerCase()).toBe('gib')
})

test('фраза для пропуска Perfekt: aux — основной haben или sein, Partizip II глагола подчёркнут; письмом — основной Partizip II', () => {
  let n = 0
  for (const w of courseVerbs().filter(perf.fits)) {
    const a = data.cloze(w.id, 'perf:aux')
    const p = data.cloze(w.id, 'perf:pp')
    if (a) {
      n++
      expect(counter(a.gap.text)?.aux, `${w.id}: ${a.de}`).toBe(w.aux[0])
      expect(pps(w), `${w.id}: ${a.de}`).toContain(a.word?.text)
    }
    if (p) expect(p.gap.text, `${w.id}: ${p.de}`).toBe(pps(w)[0])
  }
  expect(n).toBeGreaterThan(500)
  expect(data.cloze('v:gehen', 'perf:aux')?.gap.text.toLowerCase()).toMatch(/^(bin|bist|ist|sind|seid)$/)
  const ex = data.example('v:machen', 'perf')
  expect([ex?.word, ex?.also?.text].map((x) => x?.toLowerCase()).some((x) => /^(habe|hast|hat|haben|habt)$/.test(x ?? ''))).toBe(true)
})

test('Präteritum: только sein и haben, у них формы всех лиц; фраза и пример — с формой этого лица', () => {
  expect(courseVerbs().filter(pret.fits).map((w) => w.lemma).sort()).toEqual(['haben', 'sein'])
  for (const w of courseVerbs().filter(pret.fits)) {
    expect(persons(w, 'past'), w.id).toEqual([...PERSONS])
    for (const p of PERSONS)
      for (const c of [data.cloze(w.id, `past:${p}`), data.example(w.id, `past:${p}`)]) {
        const t = c && ('gap' in c ? c.gap.text : c.word)
        if (t) expect(w.past[at(p)], `${w.id} ${p}: ${c.de}`).toContain(t.toLowerCase())
      }
  }
  expect(data.cloze('v:sein', 'past:2s')?.gap.text.toLowerCase()).toBe('warst')
})

test('пример к спряжению — с этим лицом в Präsens; у отделяемого выделена приставка', () => {
  const ex = data.example('v:fahren', 'pres:2s')
  expect(ex?.word.toLowerCase()).toBe('fährst')
  const auf = data.example('v:aufstehen', 'pres:3s')
  expect(auf?.word.toLowerCase()).toBe('steht')
  expect(auf?.also?.text).toBe('auf')
  expect(around(auf!.de, 'auf', auf!.also!.nth)[1]).toBe('auf')
  // не Imperativ, который разметка путает с Präsens («Steht auf, Brüder!»)
  for (const w of courseVerbs().filter((x) => x.level === 'A1'))
    for (const p of PERSONS) {
      const e = data.example(w.id, `pres:${p}`)
      if (e) expect(e.de.endsWith('!'), `${w.id} ${p}: ${e.de}`).toBe(false)
    }
})

test('подсказка окончаний: у слабых и сильных — по лицу, у неправильных нет', () => {
  expect(data.hint('v:lernen', 'pres:3s')).toMatchObject({ text: 'er/sie/es → -t', ok: true })
  expect(data.hint('v:fahren', 'pres:2s')).toMatchObject({ text: 'du → -st', ok: true })
  // основа на s, ß, z, x: du = er, -t — подправило, одно у всех: heißt и liest не расходятся
  expect(data.hint('v:heißen', 'pres:2s')).toMatchObject({ text: 'основа на s, ß, z, x: du → -t', ok: true })
  expect(data.hint('v:lesen', 'pres:2s')).toMatchObject({ text: 'основа на s, ß, z, x: du → -t', ok: true })
  for (const v of ['v:sein', 'v:haben', 'v:können', 'v:wissen', 'v:werden', 'v:tun']) expect(data.hint(v, 'pres:2s'), v).toBeNull()
  // неправильные по ядру — те же, что без подсказки в базе
  for (const w of courseVerbs()) expect(!!data.hint(w.id, 'pres:1s') || verbClass(w).cls === 'irregular' || !w.pres[0]!.length, w.id).toBe(true)
})

// фразы клеток правила: ответ клетки по порядку, у каждой фразы — form (что в пропуске) и проверка правила
// min — рамок у клетки не меньше: у правил на словах времени (месяцы, часы) и у sondern фраз мало
function frames(rule: string, answers: string[], each: (c: Cell, f: Cell['frames'][number], form: string) => void, min = 100) {
  const cells = data.words.filter((w): w is Cell => w.pos === 'cell' && w.rule === rule)
  expect(cells.map((c) => c.answer)).toEqual(answers)
  const course = new Set(data.words.map((w) => w.id))
  for (const c of cells) {
    expect(c.frames.length, c.id).toBeGreaterThan(min)
    for (const f of c.frames) {
      expect(f.words.length > 0 && f.words.every((w) => course.has(w)), f.id).toBe(true)
      expect(f.tr, f.id).toBeTruthy()
      each(c, f, f.de.slice(f.gap[0], f.gap[0] + f.gap[1]).toLowerCase())
    }
  }
}

test('nicht или kein: в пропуске — форма ответа клетки, решающее — за ним, слова фраз — слова курса, и они есть', () => {
  frames('neg', ['kein', 'nicht', 'nicht'], (c, f, form) => {
    expect(c.answer === 'kein' ? form.startsWith('kein') : form === 'nicht', `${f.id} ${f.de}`).toBe(true)
    expect(f.mark[0], f.id).toBeGreaterThan(f.gap[0])
    expect(f.mark[0] + f.mark[1], f.id).toBeLessThan(f.de.length)
  })
})

test('Nominativ или Akkusativ: в пропуске — одна из пары форм, верная по клетке; решающее — с пропуском', () => {
  frames('case', ['nom', 'acc', 'acc'], (c, f, form) => {
    expect(f.buttons?.[c.answer === 'nom' ? 0 : 1], `${f.id} ${f.de}`).toBe(form)
    expect(f.mark[0] <= f.gap[0] && f.gap[0] + f.gap[1] <= f.mark[0] + f.mark[1], f.id).toBe(true)
    expect(f.why === 0 || (c.answer === 'nom' && f.why === 1), f.id).toBe(true)
  })
})

test('окончания прилагательных: пропуск — окончание внутри слова, верное — оно же', () => {
  frames('adj', ['ending', 'ending', 'ending'], (_, f, form) => {
    expect(f.right, `${f.id} ${f.de}`).toBe(form)
    expect(['e', 'en', 'er', 'es']).toContain(form)
    expect(/\p{L}/u.test(f.de[f.gap[0] - 1] ?? ''), f.id).toBe(true)
    expect(f.why, f.id).toBeLessThan(5)
  })
})

test('ein, mein, dieser: пропуск — слово целиком, верное — одна из кнопок, решающее — существительное за ним', () => {
  frames('det', ['form', 'form'], (c, f, form) => {
    expect(f.right, `${f.id} ${f.de}`).toBe(form)
    expect(f.buttons, f.id).toContain(form)
    expect(f.buttons!.length, f.id).toBe(c.id.endsWith('ein') ? 2 : 3)
    expect(f.mark[0], f.id).toBeGreaterThan(f.gap[0] + f.gap[1])
    expect(f.why, f.id).toBeLessThan(4)
  })
})

test('am, um, im: пропуск — предлог перед словом времени, верный — он же; кнопки — все три; решающее — за пропуском', () => {
  frames(
    'time',
    ['am', 'um', 'im'],
    (c, f, form) => {
      expect(f.right, `${f.id} ${f.de}`).toBe(form)
      expect(form, `${f.id} ${f.de}`).toBe(c.answer)
      expect(f.buttons).toEqual(['am', 'um', 'im'])
      expect(f.mark[0], f.id).toBeGreaterThan(f.gap[0] + f.gap[1])
      expect(f.why, f.id).toBeLessThan(c.why.length)
    },
    20,
  )
})

test('aber или sondern: пропуск — союз после запятой, верный — он же; sondern — после отрицания, aber — без него', () => {
  frames(
    'sondern',
    ['sondern', 'aber'],
    (c, f, form) => {
      expect(f.right, `${f.id} ${f.de}`).toBe(form)
      expect(form, `${f.id} ${f.de}`).toBe(c.answer)
      expect(f.buttons).toEqual(['aber', 'sondern'])
      // решающее — до пропуска: отрицание с тем, что оно отрицает, или часть фразы без отрицания
      expect(f.mark[0] + f.mark[1], f.id).toBeLessThan(f.gap[0])
      const before = f.de.slice(0, f.gap[0])
      expect(/\b(nicht|kein\w*|nie|niemals|nichts|niemand)\b/i.test(before), `${f.id} ${f.de}`).toBe(form === 'sondern')
    },
    20,
  )
})

test('числа: ступени покрывают 0–1000 по разу, у каждого числа слово; вопрос и варианты — числа базы', () => {
  const ns = data.words.filter((w) => w.pos === 'num')
  const all = ns.flatMap((w) => w.words.map(([n]) => n)).sort((a, b) => a - b)
  expect(all).toEqual([...Array(1001).keys()])
  num.use!(data.words, data.themes)
  for (const w of ns) {
    expect(w.shown.every((n) => w.words.some(([x]) => x === n)), w.id).toBe(true)
    for (const [n, fs] of w.words) {
      expect(fs.length, `${n}`).toBeGreaterThan(0)
      expect(near(n), `${n}`).toHaveLength(3)
    }
  }
  expect(formsOf(47)[0]).toBe('siebenundvierzig')
  expect(num.check(ns[0]!, answerOf('101', 'hundertundeins'), 'word+write')).toBe(true)
})

test('пакеты записей: у каждой буквы с названием — запись; ключи слов — леммы курса и артикли; запись — файл m4a', () => {
  const pack = (name: string) => parseMedia(new Uint8Array(readFileSync(`build/media-${name}.bin`)).buffer)
  const abc = pack('letters')
  const named = data.words.filter((w) => w.pos === 'letter' && w.name).map((w) => w.lemma)
  expect([...abc.keys.keys()].sort()).toEqual(named.sort())
  const words = pack('words')
  const lemmas = new Set([...data.words.filter(isLexeme).map((w) => w.lemma), 'der', 'die', 'das'])
  expect([...words.keys.keys()].filter((k) => !lemmas.has(k))).toEqual([])
  for (const p of [abc, words])
    for (const k of p.keys.keys()) expect(new TextDecoder().decode(new Uint8Array(clip(p, k)!, 4, 4)), k).toBe('ftyp')
})
