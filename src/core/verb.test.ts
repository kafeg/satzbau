import { expect, test } from 'vitest'
import { AUFSTEHEN, BRINGEN, FAHREN, GEBEN, GEHEN, KOENNEN, LERNEN, SEIN, verb } from './test-words.ts'
import { infinitive, presForms, verbClass, vowelChange, withPronoun } from './verb.ts'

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
