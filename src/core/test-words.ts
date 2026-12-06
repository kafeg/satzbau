// Слова для тестов ядра.
import type { Cell, Frame, Gender, Noun, Verb } from './types.ts'

export const noun = (lemma: string, gender: Gender[] = ['m'], extra: Partial<Noun> = {}): Noun => ({
  id: `n:${lemma}`,
  pos: 'noun',
  lemma,
  gender,
  plural: [],
  number: 'sg',
  ru: null,
  ipa: null,
  level: 'A1',
  freq: null,
  skip: {},
  ...extra,
})

// глагол: шесть форм Präsens по лицам (вариант — через «/»: «backst/bäckst»), Präteritum er (лица — в extra.past), Partizip II
export const verb = (lemma: string, pres: string[], past: string, pp: string, extra: Partial<Verb> = {}): Verb => ({
  id: `v:${lemma}`,
  pos: 'verb',
  lemma,
  pres: pres.map((x) => (x ? x.split('/') : [])),
  past: [[], [], [past], [], [], []],
  pp: [pp],
  aux: ['haben'],
  sep: pres[2]!.includes(' '),
  imp: [[], [], []],
  refl: false,
  asked: null,
  preterite: false,
  ru: null,
  ipa: null,
  level: 'A1',
  freq: null,
  skip: {},
  ...extra,
})

export const FAHREN = verb('fahren', ['fahre', 'fährst', 'fährt', 'fahren', 'fahrt', 'fahren'], 'fuhr', 'gefahren', {
  imp: [['fahr', 'fahre'], ['fahrt'], ['fahren Sie']],
})
export const LERNEN = verb('lernen', ['lerne', 'lernst', 'lernt', 'lernen', 'lernt', 'lernen'], 'lernte', 'gelernt')
export const SEIN = verb('sein', ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'], 'war', 'gewesen', { imp: [['sei'], ['seid'], ['seien Sie']] })
export const HABEN = verb('haben', ['habe', 'hast', 'hat', 'haben', 'habt', 'haben'], 'hatte', 'gehabt')
export const KOENNEN = verb('können', ['kann', 'kannst', 'kann', 'können', 'könnt', 'können'], 'konnte', 'gekonnt')
export const AUFSTEHEN = verb('aufstehen', ['stehe auf', 'stehst auf', 'steht auf', 'stehen auf', 'steht auf', 'stehen auf'], 'stand auf', 'aufgestanden', {
  imp: [['steh auf', 'stehe auf'], ['steht auf'], ['stehen Sie auf']],
})
export const BACKEN = verb('backen', ['backe', 'backst/bäckst', 'backt/bäckt', 'backen', 'backt', 'backen'], 'backte', 'gebacken', {
  imp: [['back', 'backe'], ['backt'], ['backen Sie']],
})
export const BRINGEN = verb('bringen', ['bringe', 'bringst', 'bringt', 'bringen', 'bringt', 'bringen'], 'brachte', 'gebracht')
export const GEBEN = verb('geben', ['gebe', 'gibst', 'gibt', 'geben', 'gebt', 'geben'], 'gab', 'gegeben', { imp: [['gib'], ['gebt'], ['geben Sie']] })
export const GEHEN = verb('gehen', ['gehe', 'gehst', 'geht', 'gehen', 'geht', 'gehen'], 'ging', 'gegangen')

// клетка правила (rule — файл cells/<rule>.yaml): по фразе t:0, t:1… на каждое слово курса из words
const frame = (id: string, word: string): Frame => ({ id, de: 'kein Wort.', tr: 'нет слова', gap: [0, 4], mark: [5, 4], words: [word], buttons: null, right: null, why: 0 })
export const cell = (rule: string, lemma: string, words: string[], extra: Partial<Cell> = {}): Cell => ({
  id: `${rule}-${lemma}`,
  pos: 'cell',
  rule,
  lemma,
  answer: lemma,
  text: '',
  pairs: [],
  why: ['{}'],
  frames: words.map((w, i) => frame(`t:${i}`, w)),
  n: 0,
  ru: null,
  level: 'A1',
  freq: null,
  skip: {},
  ...extra,
})
