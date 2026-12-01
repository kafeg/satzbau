import { expect, test } from 'vitest'
import { AUFSTEHEN, BRINGEN, FAHREN, GEBEN, GEHEN, HABEN, KOENNEN, LERNEN, SEIN, verb } from './test-words.ts'
import { infinitive, order, presForms, verbClass, vowelChange, withPronoun } from './verb.ts'

test('класс по формам: слабый, сильный, смешанный, неправильный; смена гласной — отдельно', () => {
  expect(verbClass(LERNEN)).toEqual({ cls: 'weak', vowel: false })
  expect(verbClass(FAHREN)).toEqual({ cls: 'strong', vowel: true })
  expect(verbClass(GEHEN)).toEqual({ cls: 'strong', vowel: false })
  expect(verbClass(BRINGEN)).toEqual({ cls: 'mixed', vowel: false })
  expect(verbClass(SEIN).cls).toBe('irregular')
  expect(verbClass(KOENNEN).cls).toBe('irregular')
  // отделяемая приставка класс не меняет: aufstehen — как stehen
  expect(verbClass(AUFSTEHEN)).toEqual({ cls: 'strong', vowel: false })
})

test('смена гласной: пара для метки', () => {
  expect(vowelChange(FAHREN)).toEqual(['a', 'ä'])
  expect(vowelChange(GEBEN)).toEqual(['e', 'i'])
  expect(vowelChange(verb('lesen', ['lese', 'liest', 'liest', 'lesen', 'lest', 'lesen'], 'las', 'gelesen'))).toEqual(['e', 'ie'])
  expect(vowelChange(verb('laufen', ['laufe', 'läufst', 'läuft', 'laufen', 'lauft', 'laufen'], 'lief', 'gelaufen'))).toEqual(['au', 'äu'])
  expect(vowelChange(LERNEN)).toBeNull()
})

test('форма равна инфинитиву у wir и sie, с приставкой — тоже', () => {
  expect(infinitive(FAHREN, '1p')).toBe(true)
  expect(infinitive(SEIN, '1p')).toBe(false)
  expect(infinitive(AUFSTEHEN, '3p')).toBe(true)
  expect(infinitive(FAHREN, '2p')).toBe(false)
})

test('варианты — все разные формы; возвратное местоимение — после глагола, до приставки', () => {
  expect(presForms(FAHREN)).toEqual(['fahre', 'fährst', 'fährt', 'fahren', 'fahrt'])
  expect(presForms(AUFSTEHEN)).toEqual(['stehe auf', 'stehst auf', 'steht auf', 'stehen auf'])
  expect(withPronoun('freue', '1s')).toBe('freue mich')
  expect(withPronoun('ziehe an', '2s')).toBe('ziehe dich an')
})

test('порядок новых глаголов у «Слов»: внутри полосы частотности sein, haben, неправильные, слабые и без смены гласной, со сменой гласной', () => {
  const f = (w: typeof FAHREN, freq: number) => ({ ...w, freq })
  const ws = [f(FAHREN, 100), f(LERNEN, 100), f(GEHEN, 100), f(KOENNEN, 100), f(HABEN, 100), f(SEIN, 100)]
  expect([...ws].sort((a, b) => order(a) - order(b)).map((w) => w.lemma)).toEqual(['sein', 'haben', 'können', 'lernen', 'gehen', 'fahren'])
  // класс — внутри полосы, а не по всему списку: частый сильный раньше редкого слабого
  expect(order(f(FAHREN, 200))).toBeLessThan(order(f(LERNEN, 300)))
  expect(order(f(KOENNEN, 300))).toBeGreaterThan(order(f(FAHREN, 200)))
})
