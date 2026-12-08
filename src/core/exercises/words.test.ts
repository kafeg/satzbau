import { beforeAll, expect, test } from 'vitest'
import { type Step, results, steps } from '../lesson.ts'
import { answer, asked, cards, firstTry, fresh, next, start } from '../run.ts'
import { init, replay } from '../srs.ts'
import { FAHREN, LERNEN, noun } from '../test-words.ts'
import { first, others, read, use, words } from './words.ts'

const oma = noun('Oma', ['f'], { ru: 'бабушка' })
const gross = noun('Großmutter', ['f'], { ru: 'бабушка, прабабушка' })
const tisch = noun('Tisch', ['m'], { ru: 'стол' })
const stuhl = noun('Stuhl', ['m'], { ru: 'стул, табурет' })
const bett = noun('Bett', ['n'], { ru: 'кровать' })
const lampe = noun('Lampe', ['f'], { ru: 'лампа' })
const tuer = noun('Tür', ['f'], { ru: 'дверь' })
const kueche = noun('Küche', ['f'], { ru: 'кухня', level: 'A2' })
const fahren = { ...FAHREN, ru: 'ехать, ездить' }
const lernen = { ...LERNEN, ru: 'учить' }
const ALL = [oma, gross, tisch, stuhl, bett, lampe, tuer, kueche, fahren, lernen, noun('Ohne')]

beforeAll(async () => {
  await init()
  use(ALL)
})

test('слова — только с переводом; первый перевод — до запятой', () => {
  expect(ALL.filter((w) => words.fits(w)).map((w) => w.lemma)).not.toContain('Ohne')
  expect(first(fahren)).toBe('ехать')
})

test('варианты: та же часть речи и род, без общего значения; тема, потом уровень, потом любой уровень', () => {
  for (let r = 0; r < 1; r += 0.05) {
    const xs = others(oma, r)
    expect(xs).toHaveLength(3)
    // Großmutter — тоже «бабушка»: вместе с Oma не встаёт
    expect(xs.map((x) => x.lemma)).not.toContain('Großmutter')
    expect(xs.every((x) => x.pos === 'noun' && x.gender[0] === 'f')).toBe(true)
  }
  expect(others(fahren, 0.3).map((x) => x.lemma)).toEqual(['lernen'])
  // в теме хватает слов этого рода — варианты из неё
  const f = (l: string) => noun(l, ['f'], { ru: l.toLowerCase() })
  const home = [f('Wand'), f('Decke'), f('Treppe'), f('Küche')]
  const away = [f('Bahn'), f('Straße'), f('Ampel')]
  use([...home, ...away], [{ id: 'home', title: 'Дом', words: home.map((w) => w.id) }])
  for (let r = 0; r < 1; r += 0.1) expect(others(home[0]!, r).every((x) => home.some((h) => h.id === x.id))).toBe(true)
  use(ALL)
})

test('варианты: другое произношение — по транскрипции Rad и Rat не различить', () => {
  const rad = noun('Rad', ['n'], { ru: 'колесо', ipa: '[ʁaːt]' })
  const rat = noun('Rat', ['n'], { ru: 'совет', ipa: '[ʁaːt]' })
  const n = (l: string) => noun(l, ['n'], { ru: l.toLowerCase(), ipa: `[${l}]` })
  use([rad, rat, n('Bett'), n('Haus'), n('Dach')])
  for (let r = 0; r < 1; r += 0.1) expect(others(rad, r).map((x) => x.lemma)).not.toContain('Rat')
  use(ALL)
})

test('письмом — у всех; слово того же первого перевода тоже верно: Großmutter у карточки Oma', () => {
  expect(words.text!.forms(oma, undefined, 'ru+write')).toEqual(['Oma'])
  expect(words.text!.forms(tisch, undefined, 'ru+write')).toEqual(['Tisch'])
  expect(read(oma, 'Großmutter', 'ru+write')).toBe(gross.id)
  expect(words.check(oma, read(oma, 'grossmutter', 'ru+write'), 'ru+write')).toBe(true)
  expect(words.check(oma, read(oma, 'die Großmutter', 'ru+speak'), 'ru+speak')).toBe(true)
  // общий только не первый перевод — не то же слово: Tante не «бабушка»
  expect(words.check(oma, read(oma, 'Tisch', 'ru+write'), 'ru+write')).toBe(false)
  expect(read(tisch, 'tisch', 'ru+write')).toBe(tisch.id)
  // голосом артикль можно сказать
  expect(read(tisch, 'der Tisch', 'ru+speak')).toBe(tisch.id)
  expect(read(tisch, 'der Tisch', 'ru+write')).toBe('der Tisch')
  // другое слово курса — его id: неверно, но разбор скажет, чьё это значение
  expect(read(oma, 'tisch', 'ru+write')).toBe(tisch.id)
  expect(read(oma, 'Tsch', 'ru+write')).toBe('Tsch')
})

test('знакомство: «Дальше» — ответ ok: 0; слово уходит в конец урока вопросом, в итоге — не ошибка и не в счёте', () => {
  const card = { ex: words, word: tisch, fresh: true }
  const [s] = steps([card], replay([]), () => true, [], () => 0.5)
  expect(s!.how).toBe('intro')
  expect(results(s!, [])).toEqual([{ card: s!.cards[0], ok: false, given: '', got: [] }])
  const q: Step = { how: 'word', cards: [{ ex: words, word: stuhl, fresh: false }], retry: false }
  let l = next(answer(start([s!, q]), [false]))
  expect(l.steps.map((x) => [x.how, x.retry])).toEqual([['intro', false], ['word', false], ['word', true]])
  l = next(answer(l, [false]))
  expect(cards(l)).toHaveLength(2)
  expect(asked(l).map((c) => c.word.lemma)).toEqual(['Stuhl'])
  expect(fresh(l).map((c) => c.word.lemma)).toEqual(['Tisch'])
  expect(l.wrong.map((c) => c.word.lemma)).toEqual(['Stuhl'])
  expect(firstTry(l)).toBe(0)
})

test('повтор «Слов» — подачи с вопросом, знакомства нет', () => {
  const m = replay([{ t: 1_800_000_000_000, ex: 'words', word: tisch.id, ok: 0, given: '', how: 'intro' }])
  const seen = new Set<string>()
  for (let k = 0; k < 40; k++) {
    let x = k / 40
    const [s] = steps([{ ex: words, word: tisch, fresh: false }], m, () => true, ['write', 'speak'], () => (x = (x + 0.37) % 1))
    seen.add(s!.how)
  }
  expect(seen.has('intro')).toBe(false)
  expect([...seen].sort()).toEqual(['ipa', 'listen', 'ru', 'ru+speak', 'ru+write', 'word'])
})
