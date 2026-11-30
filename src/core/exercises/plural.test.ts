import { expect, test } from 'vitest'
import { noun } from '../test-words.ts'
import { SINGULAR, canUmlaut, parse, plural, right, typesFor } from './plural.ts'

const t = (lemma: string, form: string) => {
  const p = parse(lemma, form)
  return p && `${p.uml ? '¨' : ''}${p.end || '0'}`
}

test('пять типов окончаний и умлаут', () => {
  expect(t('Tisch', 'Tische')).toBe('e')
  expect(t('Zahn', 'Zähne')).toBe('¨e')
  expect(t('Kind', 'Kinder')).toBe('er')
  expect(t('Haus', 'Häuser')).toBe('¨er')
  expect(t('Fahrrad', 'Fahrräder')).toBe('¨er')
  expect(t('Lampe', 'Lampen')).toBe('en')
  expect(t('Frau', 'Frauen')).toBe('en')
  expect(t('Lehrerin', 'Lehrerinnen')).toBe('en')
  expect(t('Auto', 'Autos')).toBe('s')
  expect(t('Lehrer', 'Lehrer')).toBe('0')
  expect(t('Apfel', 'Äpfel')).toBe('¨0')
  expect(t('Bus', 'Busse')).toBe('e')
  expect(t('Ergebnis', 'Ergebnisse')).toBe('e')
})

test('формы вне пяти типов не разбираются: слово спрашивается только письмом', () => {
  expect(t('Museum', 'Museen')).toBeNull()
  expect(t('Firma', 'Firmen')).toBeNull()
  expect(t('Werkstatt', 'Werkstätten')).toBeNull()
  const museum = noun('Museum', ['n'], { plural: ['Museen'] })
  expect(plural.fits(museum)).toBe(true)
  expect(plural.chooses!(museum)).toBe(false)
  expect(plural.chooses!(noun('Tisch', ['m'], { plural: ['Tische'] }))).toBe(true)
  expect(plural.check(museum, plural.read!(museum, 'museen', undefined, 'word+write'), 'word+write')).toBe(true)
  expect(plural.check(museum, plural.read!(museum, 'Museums', undefined, 'word+write'), 'word+write')).toBe(false)
})

test('письмом: написанное читается в тип, проверка — по самой форме; во фразе — только plural[0]', () => {
  const buch = noun('Buch', ['n'], { plural: ['Bücher'] })
  expect(plural.read!(buch, 'buecher', undefined, 'word+write')).toEqual({ uml: true, end: 'er', form: 'Bücher' })
  expect(plural.read!(buch, 'Bucher', undefined, 'word+write')).toEqual({ uml: false, end: 'er', form: 'Bucher' })
  expect(plural.check(buch, plural.read!(buch, 'Bucher', undefined, 'word+write'), 'word+write')).toBe(false)
  const mann = noun('Mann', ['m'], { plural: ['Männer', 'Mannen'] })
  expect(plural.check(mann, plural.read!(mann, 'Mannen', undefined, 'word+write'), 'word+write')).toBe(true)
  expect(plural.check(mann, plural.read!(mann, 'Mannen', undefined, 'phrase+write'), 'phrase+write')).toBe(false)
  expect(plural.written!(noun('Obst', ['n'], { plural: [] }), undefined, 'word+write')).toEqual([])
})

test('слово без множественного спрашивается, ответ — «kein Pl.»', () => {
  const obst = noun('Obst', ['n'], { plural: [] })
  const tisch = noun('Tisch', ['m'], { plural: ['Tische'] })
  expect(plural.fits(obst)).toBe(true)
  expect(right(obst, SINGULAR, 'word')).toBe(true)
  expect(right(obst, { uml: false, end: 'e' }, 'word')).toBe(false)
  expect(right(tisch, SINGULAR, 'word')).toBe(false)
  expect(typesFor('Tisch').at(-1)).toEqual(SINGULAR)
  expect(plural.key(SINGULAR)).toBe('none')
})

test('засчитывается тип любой формы из списка', () => {
  const konto = noun('Konto', ['n'], { plural: ['Kontos', 'Konten'] })
  expect(right(konto, { uml: false, end: 's' }, 'word')).toBe(true)
  expect(right(konto, { uml: false, end: 'en' }, 'word')).toBe(false) // Konten — не по типу -(e)n от Konto
  const zahn = noun('Zahn', ['m'], { plural: ['Zähne'] })
  expect(right(zahn, { uml: true, end: 'e' }, 'word')).toBe(true)
  expect(right(zahn, { uml: false, end: 'e' }, 'word')).toBe(false)
})

test('во фразе с пропуском засчитывается только тип формы из пропуска (plural[0]), в основной подаче — любой', () => {
  const stock = noun('Stock', ['m'], { plural: ['Stöcke', 'Stocks'] })
  expect(right(stock, { uml: false, end: 's' }, 'word')).toBe(true)
  expect(right(stock, { uml: false, end: 's' }, 'phrase')).toBe(false)
  expect(right(stock, { uml: true, end: 'e' }, 'phrase')).toBe(true)
  expect(plural.check(stock, { uml: false, end: 's' }, 'phrase')).toBe(false)
})

test('умлаут возможен только при a, o, u в основе', () => {
  expect(canUmlaut('Tisch')).toBe(false)
  expect(canUmlaut('Haus')).toBe(true)
  expect(canUmlaut('Ärztin')).toBe(false)
  expect(canUmlaut('Freund')).toBe(false)
  expect(canUmlaut('Eule')).toBe(false)
})

test('варианты: восемь типов, умлаутные — только если в слове есть a, o, u', () => {
  expect(typesFor('Zug')).toHaveLength(9)
  expect(typesFor('Kind')).toHaveLength(6)
  expect(typesFor('Kind').some((t) => t.uml)).toBe(false)
})

test('голосом: артикль можно сказать — «die Bücher»', () => {
  const buch = noun('Buch', ['n'], { plural: ['Bücher'] })
  expect(plural.check(buch, plural.read!(buch, 'die Bücher', undefined, 'word+speak'), 'word+speak')).toBe(true)
  expect(plural.check(buch, plural.read!(buch, 'die Bücher', undefined, 'word+write'), 'word+write')).toBe(false)
})
