// Хранилище настроек и состояния приложения: единственное место с localStorage (docs/app.md, «Настройки»). Что
// хранится и значения по умолчанию — только core/settings.ts; экраны берут значения отсюда (usePrefs) и пишут setPref.
// Это удобство, а не прогресс: не запомнилось — работают значения по умолчанию.
import { useSyncExternalStore } from 'react'
import { type Prefs, parse } from '../core/settings.ts'

export type { Prefs }

const KEY = 'satzbau.prefs'
// ключи до общего описания: читаются, пока их нет в общем (первый setPref их туда перенесёт)
const OLD: Partial<Record<keyof Prefs, [string, (v: string) => unknown]>> = {
  level: ['satzbau.level', String],
  topic: ['satzbau.theme', String],
  said: ['satzbau.said', (v) => v === '1'],
  version: ['satzbau.version', String],
}

function read(): Prefs {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
    for (const [k, [old, f]] of Object.entries(OLD)) {
      const v = localStorage.getItem(old)
      if (!(k in x) && v !== null) x[k] = f(v)
    }
    return parse(x)
  } catch {
    return parse({})
  }
}

let now: Prefs | null = null
const subs = new Set<() => void>()

export const prefs = (): Prefs => (now ??= read())

export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  now = { ...prefs(), [k]: v }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // просто не запомнится
  }
  subs.forEach((f) => f())
}

export function onPrefs(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

export const usePrefs = (): Prefs => useSyncExternalStore(onPrefs, prefs, prefs)
