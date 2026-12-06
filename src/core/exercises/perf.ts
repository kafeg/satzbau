// Упражнение «Perfekt» (docs/ex-perf.md): карточка — глагол. Кнопками спрашиваем haben или sein («er ___ gemacht.»),
// письмом и голосом — Partizip II: без фразы — Perfekt целиком («er ___ ___.» → «hat gearbeitet»), во фразе — пропуск
// Partizip II. Вопрос показа — от подачи: aux или pp.
import { type Last } from '../srs.ts'
import { same } from '../text.ts'
import { type How, askOf, speaks, texted, type Verb, type Word, writeOf } from '../types.ts'
import { modal } from '../verb.ts'
import { type Exercise } from './exercise.ts'

export type Aux = 'haben' | 'sein'
export const AUX: Aux[] = ['haben', 'sein']
// ответ: aux — вспомогательный (написанное не haben и не sein — как написано), pp — Partizip II; null — не спрашивали
// (кнопками — только aux, во фразе письмом — только pp)
export type Perf = { aux: string | null; pp: string | null }
export type Part = 'aux' | 'pp'

// формы haben и sein в Präsens по лицам: кнопки во фразе — та же форма другого глагола (sind ↔ haben)
const FORMS: Record<Aux, string[]> = { haben: ['habe', 'hast', 'hat', 'haben', 'habt'], sein: ['bin', 'bist', 'ist', 'sind', 'seid'] }
// форма er (у безличного — es): hat, ist
export const er = (a: Aux) => FORMS[a][2]!

// Partizip II в Perfekt: без формы, равной инфинитиву (Ersatzinfinitiv: hat … sehen)
export const pps = (w: Verb) => w.pp.filter((p) => p !== w.lemma)
export const subject = (w: Verb) => (w.asked ? 'es' : 'er')
// отделяемая приставка — подчёркнута в Partizip II: aufgestanden
export const prefix = (w: Verb) => (w.sep ? (w.pres[2]?.[0] ?? '').split(' ').slice(1).join('') : '')
// Perfekt без подлежащего: «hat gemacht», у возвратного — «hat sich gefreut»
export const perfekt = (w: Verb, a: string, pp: string) => [a, ...(w.refl ? ['sich'] : []), pp].join(' ')

// вопрос показа — от подачи: письмом и голосом — Partizip II, кнопками — aux
export const partOf = (how: How | undefined): Part => (how && texted(how) ? 'pp' : 'aux')
const phrased = (how: How) => askOf(how) === 'phrase'

// форма aux во фразе → тот же вспомогательный другого глагола той же формы: sind → haben; не форма — null
export function counter(form: string): { aux: Aux; other: string } | null {
  const low = form.toLowerCase()
  for (const a of AUX) {
    const i = FORMS[a].indexOf(low)
    if (i < 0) continue
    const b: Aux = a === 'haben' ? 'sein' : 'haben'
    const o = FORMS[b][i]!
    return { aux: a, other: form[0] === form[0]!.toUpperCase() ? o[0]!.toUpperCase() + o.slice(1) : o }
  }
  return null
}

// без фразы верен любой aux и любой Partizip II из данных (fahren: ist и hat); во фразе — основной: фраза для пропуска
// отобрана с ним (tools/lib/clozes.py, perf_gap)
export function right(w: Verb, a: Perf, how: How): boolean {
  if (a.aux === null && a.pp === null) return false
  const auxOk = a.aux === null || (phrased(how) ? a.aux === w.aux[0] : (w.aux as string[]).includes(a.aux))
  const ppOk = a.pp === null || (phrased(how) ? a.pp === pps(w)[0] : pps(w).includes(a.pp))
  return auxOk && ppOk
}

const SUBJECTS = ['er', 'es', 'sie']
// написанное или сказанное: во фразе — Partizip II; без фразы — «hat gearbeitet» (sich и голосом подлежащее можно
// сказать); первое слово — aux по форме er (hat, ist), иначе как написано: тогда check неверен, разбор скажет, что не так
export function read(w: Verb, said: string, _q: string | undefined, how: How): Perf {
  const ws = said
    .trim()
    .split(/\s+/)
    .filter((x) => x && x.toLowerCase() !== 'sich')
  if (speaks(how) && ws.length > 1 && SUBJECTS.includes(ws[0]!.toLowerCase())) ws.shift()
  const pp = (t: string) => pps(w).find((p) => same(t, p)) ?? t
  if (phrased(how)) return { aux: null, pp: pp(ws.join(' ')) }
  const [first = '', ...rest] = ws
  const aux = AUX.find((x) => same(first, er(x))) ?? first
  return { aux, pp: pp(rest.join(' ')) }
}

export function forms(w: Verb, how: How): string[] {
  if (phrased(how)) return pps(w).slice(0, 1)
  return w.aux.flatMap((a) => pps(w).map((p) => perfekt(w, er(a), p)))
}

export const perf: Exercise<Perf, Verb> = {
  id: 'perf',
  title: 'Perfekt',
  pos: 'verb',
  // модальные — нет: Ersatzinfinitiv («hat … machen können») — другая тема
  fits: (w: Word): w is Verb => w.pos === 'verb' && pps(w).length > 0 && w.aux.length > 0 && !modal(w) && !('perf' in w.skip),
  check: right,
  key: (a) => [a.aux, a.pp].filter((x) => x !== null).join(':'),
  hows: ['word', 'phrase', 'word+write', 'phrase+write', 'word+speak', 'phrase+speak'],
  text: { forms: (w, _q, how) => forms(w, how), read },
  field: 'perf',
  ask: (_w: Verb, _last: Last | undefined, _r: number, _only?: string[], how?: How) => partOf(how),
  again: (how) => (texted(how) ? writeOf(how) : 'word'),
}
