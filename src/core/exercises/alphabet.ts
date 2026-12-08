// Упражнение «Алфавит» (docs/ex-alphabet.md): свой вход — знакомство с буквой или сочетанием, потом на слух и «как
// читается». Вопрос показа (Card.q) — id слова записи («какие буквы?»: слово звучит, на экране с пропуском; «как
// читается»: слово на экране, буквы выделены) или name («какая буква?»: звучит название). Ответ — «вопрос|буквы» (у «как
// читается» — «вопрос|звук»): по нему после ошибки тот же вопрос.
import { askedOf, givenOf, pick } from '../asked.ts'
import type { Last } from '../srs.ts'
import type { How, Letter, Word } from '../types.ts'
import type { Exercise } from './exercise.ts'

export const NAME = 'name'
// в знакомстве — первые слова записи; первый вопрос после него — одно из них
export const SHOWN = 3
// доля «какая буква?» в повторах у буквы с названием и звуком
const NAMES = 1 / 3
// «как читается» — слово на экране, ответ — звук
const READ: How = 'word'

// все записи по порядку; по буквам — первая с ними (у d — сама буква, не «d в конце слова»): заметке разбора — чем
// звучат нажатые буквы, если это тоже запись (s перед гласной ≈ з)
let all: Letter[] = []
const byGraph = new Map<string, Letter>()
export const letterOf = (graph: string): Letter | undefined => byGraph.get(graph)

// варианты «как читается»: верный звук, звуки тех же букв в другом месте слова (d: д и т), звуки near, потом любые —
// без повторов, всего четыре
export function sounds(w: Letter): string[] {
  const same = all.filter((x) => x.graph === w.graph)
  const near = w.near.flatMap((g) => all.filter((x) => x.graph === g))
  const out = [w.sound!]
  for (const x of [...same, ...near, ...all]) if (x.sound && !out.includes(x.sound) && out.length < 4) out.push(x.sound)
  return out
}

// запись с этими буквами и этим звуком: разбор «как читается» — какое правило у нажатого звука
export const soundOf = (w: Letter, sound: string): Letter | undefined =>
  all.find((x) => x.graph === w.graph && x.sound === sound)

export function ask(w: Letter, last: Last | undefined, r: number, _only?: string[], how?: How): string {
  const ids = w.words.map((s) => s.id)
  const again = last && !last.ok ? askedOf(last.given) : null
  if (again && (ids.includes(again) || (again === NAME && w.name && how !== READ))) return again
  if (ids.length === 0) return NAME
  if (!last) return pick(ids.slice(0, SHOWN), r)
  if (how === READ) return pick(ids, r)
  if (w.name && r < NAMES) return NAME
  return pick(ids, w.name ? (r - NAMES) / (1 - NAMES) : r)
}

export const alphabet: Exercise<string, Letter> = {
  id: 'alphabet',
  title: 'Алфавит',
  entry: true,
  pos: 'base',
  fits: (w: Word): w is Letter => w.pos === 'letter',
  check: (w, a, how) => (how === READ ? givenOf(a) === w.sound : givenOf(a).toLowerCase() === w.graph),
  key: (a) => a,
  hows: ['intro', 'listen', READ],
  // «как читается» — у записи со звуком и словами
  has: (w, how) => how !== READ || (!!w.sound && w.words.length > 0),
  field: 'letter',
  ask,
  order: (w) => w.n,
  mix: true,
  use: (ws) => {
    all = ws.filter((w): w is Letter => w.pos === 'letter')
    byGraph.clear()
    for (const w of all) if (!byGraph.has(w.graph)) byGraph.set(w.graph, w)
  },
}
