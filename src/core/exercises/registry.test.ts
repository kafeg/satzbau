// Шов шага 14: упражнение другой части речи кладётся в общий реестр (проверяет tsc в npm run check).
import { expect, test } from 'vitest'
import type { Verb, Word } from '../types.ts'
import type { AnyExercise, Exercise } from './exercise.ts'
import { EXERCISES } from './index.ts'

const conj: Exercise<string, Verb> = {
  id: 'conj-test',
  title: 'спряжение (тест реестра)',
  pos: 'verb',
  fits: (w: Word): w is Verb => w.pos === 'verb',
  check: (w, a) => w.pres.some((xs) => xs.includes(a)),
  key: (a) => a,
  hows: ['word'],
  field: 'pres',
}

test('глагольное упражнение кладётся в реестр рядом с родом и множественным', () => {
  const all: AnyExercise[] = [...EXERCISES, conj]
  const fahren: Verb = { id: 'v:fahren', pos: 'verb', lemma: 'fahren', pres: [['fahre'], ['fährst'], ['fährt'], ['fahren'], ['fahrt'], ['fahren']],
    past: [['fuhr'], ['fuhrst'], ['fuhr'], ['fuhren'], ['fuhrt'], ['fuhren']], pp: ['gefahren'], aux: ['sein'], sep: false, imp: [['fahr'], ['fahrt'], ['fahren Sie']], refl: false, asked: null, preterite: false, ru: 'ехать', ipa: null, level: 'A1', freq: null, skip: {} }
  expect(all.filter((e) => e.fits(fahren)).map((e) => e.id)).toEqual(['words', 'conj', 'imp', 'perf', 'conj-test'])
  expect(conj.check(fahren, 'fährst', 'word')).toBe(true)
})

// подачи — одно место, Exercise.hows: письмо в списке — у упражнения есть что писать и как прочитать написанное
test('у упражнения с подачей письмом или голосом есть text (forms и read); первая подача — основная: у входа знакомство, у других кнопки', () => {
  for (const e of EXERCISES) {
    const w = e.hows.some((h) => h.includes('+'))
    expect(!!e.text, e.id).toBe(w)
    expect(e.hows[0], e.id).toBe(e.entry ? 'intro' : 'word')
    expect(e.hows.filter((h) => h === 'intro'), e.id).toEqual(e.entry ? ['intro'] : [])
  }
  // входы: «Алфавит», «Слова», «Готовые фразы», «Числа», «nicht или kein», «Nominativ или Akkusativ», «ein, mein, dieser» и окончания прилагательных — буквы и клетки правила не открывают род и спряжение
  expect(EXERCISES.filter((e) => e.entry).map((e) => e.id)).toEqual(['alphabet', 'words', 'phrasebook', 'num', 'neg', 'case', 'det', 'time', 'sondern', 'adj'])
})
