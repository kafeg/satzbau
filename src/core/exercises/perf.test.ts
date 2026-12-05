import { expect, test } from 'vitest'
import { AUFSTEHEN, FAHREN, GEHEN, KOENNEN, LERNEN, verb } from '../test-words.ts'
import { counter, forms, perf, read } from './perf.ts'

const GEHT = { ...GEHEN, aux: ['sein' as const] }
const FAEHRT = { ...FAHREN, aux: ['sein' as const, 'haben' as const] }
const SEHEN = verb('sehen', ['sehe', 'siehst', 'sieht', 'sehen', 'seht', 'sehen'], 'sah', 'gesehen', { pp: ['gesehen', 'sehen'] })

test('вопрос показа — от подачи: кнопками aux, письмом и голосом Partizip II', () => {
  expect(perf.ask!(LERNEN, undefined, 0, undefined, 'word')).toBe('aux')
  expect(perf.ask!(LERNEN, undefined, 0, undefined, 'phrase')).toBe('aux')
  expect(perf.ask!(LERNEN, undefined, 0, undefined, 'phrase+write')).toBe('pp')
  expect(perf.ask!(LERNEN, undefined, 0, undefined, 'word+speak')).toBe('pp')
})

test('какие глаголы: с Partizip II и aux, не модальные, не в skip', () => {
  expect(perf.fits(LERNEN)).toBe(true)
  expect(perf.fits(KOENNEN)).toBe(false)
  expect(perf.fits({ ...LERNEN, aux: [] })).toBe(false)
  expect(perf.fits({ ...LERNEN, skip: { perf: 'нет' } })).toBe(false)
})

test('без фразы верен любой aux из данных, во фразе — основной', () => {
  expect(perf.check(GEHT, { aux: 'sein', pp: null }, 'word')).toBe(true)
  expect(perf.check(GEHT, { aux: 'haben', pp: null }, 'word')).toBe(false)
  expect(perf.check(FAEHRT, { aux: 'haben', pp: null }, 'word')).toBe(true)
  expect(perf.check(FAEHRT, { aux: 'haben', pp: null }, 'phrase')).toBe(false)
  expect(perf.check(FAEHRT, { aux: 'sein', pp: null }, 'phrase')).toBe(true)
})

test('письмом: Perfekt целиком; форма, равная инфинитиву, — не ответ', () => {
  expect(forms(FAEHRT, 'word+write')).toEqual(['ist gefahren', 'hat gefahren'])
  expect(forms(SEHEN, 'word+write')).toEqual(['hat gesehen'])
  expect(forms(AUFSTEHEN, 'phrase+write')).toEqual(['aufgestanden'])
  expect(forms({ ...LERNEN, refl: true }, 'word+write')).toEqual(['hat sich gelernt'])
  expect(read(GEHT, 'ist gegangen', 'pp', 'word+write')).toEqual({ aux: 'sein', pp: 'gegangen' })
  expect(read(GEHT, 'hat gegangen', 'pp', 'word+write')).toEqual({ aux: 'haben', pp: 'gegangen' })
  expect(read(GEHT, 'gegangen', 'pp', 'word+write')).toEqual({ aux: 'gegangen', pp: '' })
  expect(perf.check(GEHT, read(GEHT, 'gegangen', 'pp', 'word+write'), 'word+write')).toBe(false)
  expect(read(GEHT, 'Er ist gegangen', 'pp', 'word+speak')).toEqual({ aux: 'sein', pp: 'gegangen' })
  expect(read(GEHT, 'Gegangen', 'pp', 'phrase+write')).toEqual({ aux: null, pp: 'gegangen' })
  expect(perf.check(SEHEN, read(SEHEN, 'hat sehen', 'pp', 'word+write'), 'word+write')).toBe(false)
  expect(perf.key({ aux: 'haben', pp: 'gelernt' })).toBe('haben:gelernt')
  expect(perf.key({ aux: 'sein', pp: null })).toBe('sein')
})

test('кнопки во фразе — та же форма другого вспомогательного', () => {
  expect(counter('sind')).toEqual({ aux: 'sein', other: 'haben' })
  expect(counter('Hast')).toEqual({ aux: 'haben', other: 'Bist' })
  expect(counter('wird')).toBeNull()
})
