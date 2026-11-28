// Выбор пользователя, настройки и мелкие флаги в localStorage (`satzbau.*`) — удобство, а не прогресс: не запомнилось
// или значение не из списка — по умолчанию (docs/app.md, «Настройки»).
import { useSyncExternalStore } from 'react'
import { NEW_PER_DAY, SIZE, VARY } from '../core/lesson.ts'
import type { How } from '../core/types.ts'

export function saved(key: string): string | null {
  try {
    return localStorage.getItem(`satzbau.${key}`)
  } catch {
    return null
  }
}

export function save(key: string, v: string) {
  try {
    localStorage.setItem(`satzbau.${key}`, v)
  } catch {
    // просто не запомнится
  }
}

export const PER_DAY = [10, 20, 30] as const
export const SIZES = [10, 15, 20] as const
export const SCHEMES = ['auto', 'light', 'dark'] as const
export type Scheme = (typeof SCHEMES)[number]

export type Prefs = {
  // занятие: новых в день, карточек в уроке, подачи в повторах кроме основной
  perDay: number
  size: number
  vary: How[]
  // звук: кнопка «послушать», голос по имени ('' — лучший немецкий на устройстве)
  say: boolean
  voice: string
  // вид: тема и подсказки клавиш на кнопках (только на компьютере)
  scheme: Scheme
  keys: boolean
}

export const DEFAULTS: Prefs = { perDay: NEW_PER_DAY, size: SIZE, vary: [...VARY], say: true, voice: '', scheme: 'auto', keys: true }

const KEY = 'prefs'

function read(): Prefs {
  let x: Partial<Record<keyof Prefs, unknown>> = {}
  try {
    x = JSON.parse(saved(KEY) ?? '{}') ?? {}
  } catch {
    // испорченная запись — по умолчанию
  }
  const one = <T>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
  return {
    perDay: one(x.perDay, PER_DAY, DEFAULTS.perDay),
    size: one(x.size, SIZES, DEFAULTS.size),
    vary: Array.isArray(x.vary) ? VARY.filter((h) => (x.vary as unknown[]).includes(h)) : DEFAULTS.vary,
    say: bool(x.say, DEFAULTS.say),
    voice: typeof x.voice === 'string' ? x.voice : DEFAULTS.voice,
    scheme: one(x.scheme, SCHEMES, DEFAULTS.scheme),
    keys: bool(x.keys, DEFAULTS.keys),
  }
}

let now: Prefs | null = null
const subs = new Set<() => void>()

export const prefs = (): Prefs => (now ??= read())

export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  now = { ...prefs(), [k]: v }
  save(KEY, JSON.stringify(now))
  subs.forEach((f) => f())
}

export function onPrefs(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

export const usePrefs = (): Prefs => useSyncExternalStore(onPrefs, prefs)
