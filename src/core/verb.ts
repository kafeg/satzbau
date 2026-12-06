// Глагол в Präsens: лица, класс по формам, смена гласной (docs/data-model.md, «Глагол: классы»).
// verbClass — то же правило, что verb_class в tools/lib/checks/verbs.py; совпадение на всех глаголах курса — src/store/db.test.ts.
import type { Verb } from './types.ts'

// лица Präsens в порядке pres: ich, du, er/sie/es, wir, ihr, sie/Sie
export const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'] as const
export type Person = (typeof PERSONS)[number]
export const PRONOUN: Record<Person, string> = { '1s': 'ich', '2s': 'du', '3s': 'er/sie/es', '1p': 'wir', '2p': 'ihr', '3p': 'sie/Sie' }
// лицо в вопросе, заметке и озвучке: коротко; «sie/Sie» — чтобы не спутать с «sie» 3 л. ед. ч.
export const ASK: Record<Person, string> = { '1s': 'ich', '2s': 'du', '3s': 'er', '1p': 'wir', '2p': 'ihr', '3p': 'sie/Sie' }
export const SHORT: Record<Person, string> = { ...ASK, '3p': 'sie' }
// возвратное местоимение лица: ich freue mich, du freust dich
export const REFLEXIVE: Record<Person, string> = { '1s': 'mich', '2s': 'dich', '3s': 'sich', '1p': 'uns', '2p': 'euch', '3p': 'sich' }

export const isPerson = (x: unknown): x is Person => PERSONS.includes(x as Person)
export const at = (p: Person) => PERSONS.indexOf(p)

export type Class = 'weak' | 'strong' | 'mixed' | 'irregular'
// класс и смена гласной у du и er (fährst, gibt, läuft); у слабых и сильных без смены — только класс
export type VerbClass = { cls: Class; vowel: boolean }

const VOWEL: [string, string][] = [['au', 'äu'], ['a', 'ä'], ['o', 'ö'], ['e', 'ie'], ['e', 'i']]

// основа инфинитива: fahren → fahr, wandern → wander, tun → tu
export function stem(inf: string): string {
  return inf.endsWith('en') ? inf.slice(0, -2) : inf.endsWith('n') ? inf.slice(0, -1) : inf
}

// основа со сменой последней гласной: fahr → fähr, geb → gieb/gib, lauf → läuf; с парой, которая её дала
function vowelStems(s: string): [string, [string, string]][] {
  const out: [string, [string, string]][] = []
  for (const [a, b] of VOWEL) {
    const i = s.lastIndexOf(a)
    if (i < 0 || (a === 'a' && s.slice(i, i + 2) === 'au') || (a === 'e' && ['ie', 'ee'].includes(s.slice(i - 1, i + 1)))) continue
    out.push([s.slice(0, i) + b + s.slice(i + a.length), [a, b]])
  }
  return out
}

const vowels = (x: string) => [...x].filter((c) => 'aeiouäöü'.includes(c)).join('')

// форма = основа + -t по правилу (fährt, arbeitet, hält)
const fitsT = (form: string, s: string) => form === s + 't' || form === s + 'et' || (s.endsWith('t') && form === s)

// основные формы без приставки: «stehe auf» → stehe; приставка — всё после глагола у er (macht wieder gut → wiedergut)
function parts(w: Pick<Verb, 'lemma' | 'pres' | 'past' | 'pp'>) {
  const first = w.pres.map((xs) => xs[0] ?? '')
  const prt = first[2]!.split(' ').slice(1).join('')
  const base = prt && w.lemma.startsWith(prt) ? w.lemma.slice(prt.length) : w.lemma
  return { word: first.map((x) => x.split(' ')[0] ?? ''), base, s: stem(base), past: (w.past[2]?.[0] ?? '').split(' ')[0] ?? '', pp: w.pp[0] ?? '' }
}

export function verbClass(w: Pick<Verb, 'lemma' | 'pres' | 'past' | 'pp'>): VerbClass {
  const { word, base, s, past: p, pp } = parts(w)
  let cls: Class
  if (
    (word[0] && word[0] === word[2]) ||
    (base.length > 1 && base.endsWith('n') && 'aiouäöü'.includes(base[base.length - 2]!)) ||
    (p.endsWith('te') && p !== s + 'te' && p !== s + 'ete' && vowels(p.slice(0, -2)) === vowels(s)) ||
    (p.length > 1 && p.endsWith('e') && !'aeiouäöüt'.includes(p[p.length - 2]!))
  )
    cls = 'irregular'
  else if ((p === s + 'te' || p === s + 'ete') && pp.endsWith('t')) cls = 'weak'
  else if (p.endsWith('te') && pp.endsWith('t')) cls = 'mixed'
  else cls = 'strong'
  return { cls, vowel: vowelChange(w) !== null }
}

// смена гласной у du и er: пара «a → ä» или null — по гласным основы, согласные не важны (nehm → nimmst)
export function vowelChange(w: Pick<Verb, 'lemma' | 'pres' | 'past' | 'pp'>): [string, string] | null {
  const { word, s } = parts(w)
  const [, du, er] = word
  if (!du || !er || fitsT(er, s)) return null
  return vowelStems(s).find(([v]) => vowels(v) === vowels(du))?.[1] ?? null
}

// как модальные: ich и er — одна форма без окончания (kann, möchte; так же wissen — weiß). То же условие — modal в
// tools/lib/clozes.py: у таких во фразе подчёркнут инфинитив в конце
export function modal(w: Pick<Verb, 'pres'>): boolean {
  const [a, , c] = w.pres.map((xs) => (xs[0] ?? '').split(' ')[0])
  return !!a && a === c
}

// форма в пропуске фразы: у отделяемого — без приставки, она стоит в конце фразы (stehst auf → stehst)
export const gapForm = (w: Pick<Verb, 'sep'>, f: string) => (w.sep ? f.split(' ')[0]! : f)

// глагол, как его учат: у возвратного — с sich («sich freuen»)
export function lemmaOf(w: Verb): string {
  return w.refl ? `sich ${w.lemma}` : w.lemma
}

// форма лица равна инфинитиву (wir fahren, sie stehen auf — без приставки как основа инфинитива)
export function infinitive(w: Verb, p: Person): boolean {
  const { word, base } = parts(w)
  return word[at(p)] === base
}

// время форм: Präsens (спряжение) или Präteritum (docs/ex-pret.md) — таблица w.pres или w.past по лицам
export type Tense = 'pres' | 'past'

// все разные формы времени без повторов, по порядку лиц: варианты ответа
export function formsOf(w: Verb, t: Tense = 'pres'): string[] {
  return [...new Set(w[t].flat())]
}

// лица, о которых спрашиваем: у которых есть форма, а у безличных — только те, что во фразах (es regnet: 3s; Verb.asked)
export function persons(w: Verb, t: Tense = 'pres'): Person[] {
  return PERSONS.filter((p) => w[t][at(p)]!.length > 0 && (!w.asked || w.asked.includes(p)))
}

// форма с возвратным местоимением после глагола: «freue mich», «ziehe mich an»
export function withPronoun(form: string, p: Person): string {
  const [v, ...rest] = form.split(' ')
  return [v, REFLEXIVE[p], ...rest].join(' ')
}

// порядок новых глаголов у «Слов» (docs/ex-words.md, «Какие слова»): полосами частотности — freq в данных округлён
// до сотни, полоса — сотня рангов; внутри полосы sein, haben, неправильные → слабые и все без смены гласной → со сменой гласной. Класс задаёт порядок внутри
// полосы, а не всего списка: иначе частые fahren, essen, sprechen шли бы после всех слабых (≈ месяц уроков)
export function order(w: Verb): number {
  const band = Math.floor((w.freq ?? 1e6) / 100)
  if (w.lemma === 'sein') return band * 10
  if (w.lemma === 'haben') return band * 10 + 1
  const c = verbClass(w)
  return band * 10 + (c.cls === 'irregular' ? 2 : c.vowel ? 4 : 3)
}
