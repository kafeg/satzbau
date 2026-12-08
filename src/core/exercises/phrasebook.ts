// Упражнение «Готовые фразы» (docs/ex-phrasebook.md): вход для фраз модуля — знакомство, потом значение кнопками, на
// слух, письмом, голосом. Ответ — id фразы: варианты — другие фразы курса.
import { arrange } from '../lesson.ts'
import { bare, plain } from '../text.ts'
import type { Phrase, Word } from '../types.ts'
import type { Exercise } from './exercise.ts'

const fits = (w: Word): w is Phrase => w.pos === 'phrase' && !('phrasebook' in w.skip)

// все фразы курса (Exercise.use): варианты и фразы того же перевода
let all: Phrase[] = []
export function use(ws: Word[]): void {
  all = ws.filter(fits)
}

export const phraseOf = (id: string): Phrase | undefined => all.find((x) => x.id === id)

// три фразы с другим переводом (с тем же — Ich heiße Tom. и Mein Name ist Tom. — вместе не встают); r — выбор показа
export const others = (w: Phrase, r: number): Phrase[] =>
  arrange(
    all.filter((x) => x.ru !== w.ru),
    r,
  ).slice(0, 3)

// написанное без знаков препинания, регистра и умлаутов: «ich heisse tom» = «Ich heiße Tom.»
const norm = (s: string) => plain(bare(s))

// написанное или сказанное — id фразы, если совпало с ней или с другой фразой курса; иначе как написано
export function read(w: Phrase, text: string): string {
  return [w, ...all].find((x) => norm(x.lemma) === norm(text))?.id ?? text.trim()
}

// верно — сама фраза или фраза того же перевода: на «Меня зовут Том.» и Ich heiße Tom., и Mein Name ist Tom.
export const right = (w: Phrase, a: string): boolean => a === w.id || all.some((x) => x.id === a && x.ru === w.ru)

export const phrasebook: Exercise<string, Phrase> = {
  id: 'phrasebook',
  title: 'Готовые фразы',
  entry: true,
  pos: 'base',
  fits,
  check: right,
  key: (a) => a,
  hows: ['intro', 'word', 'ru', 'listen', 'ipa', 'ru+write', 'listen+write', 'ru+speak'],
  text: { forms: (w) => [w.lemma], read: (w, text) => read(w, text) },
  field: 'ru',
  order: (w) => w.n,
  mix: true,
  use,
}
