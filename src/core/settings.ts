// Настройки и сохранённое состояние приложения — одно описание, одна точка правды (docs/app.md, «Настройки»):
// ключ, значение по умолчанию, допустимые значения. Значения по умолчанию есть только здесь; хранит их ui/prefs.ts,
// ядро получает параметрами. Новая настройка добавляется только сюда.
import { type How, LEVELS, type Level } from './types.ts'

type Spec<T> = { def: T; ok: (v: unknown) => boolean }

const one = <T extends string | number>(def: T, xs: readonly T[]) => ({ def, xs, ok: (v: unknown) => xs.includes(v as T) })
const flag = (def: boolean): Spec<boolean> => ({ def, ok: (v) => typeof v === 'boolean' })
const text = (def: string): Spec<string> => ({ def, ok: (v) => typeof v === 'string' })
const time = (def: number): Spec<number> => ({ def, ok: (v) => typeof v === 'number' && Number.isFinite(v) })
// подмножество списка: из хранилища берутся только известные значения
const some = <T extends string>(def: readonly T[], xs: readonly T[]) => ({ def, xs, ok: (v: unknown) => Array.isArray(v) && v.every((x) => xs.includes(x)) })

export const SCHEMES = ['auto', 'light', 'dark'] as const
export type Scheme = (typeof SCHEMES)[number]
// подачи в повторах, которые можно выключить; основная — всегда
export const VARIES = ['phrase', 'board'] as const satisfies readonly How[]

export const SPEC = {
  // занятие
  perDay: one(20, [10, 20, 30]),
  size: one(10, [10, 15, 20]),
  vary: some<How>(VARIES, VARIES),
  // звук: кнопка «послушать», голос по имени ('' — лучший немецкий на устройстве, ui/speech.ts)
  say: flag(true),
  voice: text(''),
  // вид
  scheme: one<Scheme>('auto', SCHEMES),
  keys: flag(true),
  // обновления: проверять сами (не чаще раза в сутки); выключено — приложение само в сеть не ходит
  autoCheck: flag(false),
  // что учим — выбирается на главной
  level: one<Level>('A1', LEVELS),
  topic: text(''),
  // состояние: подсказку про беззвучный режим уже показали; версия прошлого запуска; время последней проверки обновлений
  said: flag(false),
  version: text(''),
  checked: time(0),
}

export type Prefs = { -readonly [K in keyof typeof SPEC]: (typeof SPEC)[K]['def'] extends readonly (infer U)[] ? U[] : (typeof SPEC)[K]['def'] }

export const DEFAULTS = Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, s.def])) as Prefs

// сохранённое → настройки: неизвестное или битое значение — по умолчанию, лишние ключи — мимо
export function parse(raw: unknown): Prefs {
  const x = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, s.ok(x[k]) ? x[k] : s.def])) as Prefs
}
