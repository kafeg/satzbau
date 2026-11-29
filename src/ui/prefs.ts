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
    const x = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, unknown>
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

// пишется поверх свежего чтения: другая вкладка могла поменять другие настройки
export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  now = { ...read(), [k]: v }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // просто не запомнится
  }
  subs.forEach((f) => f())
}

// другая вкладка записала настройки — эта берёт их сразу
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    now = read()
    subs.forEach((f) => f())
  })

export function onPrefs(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

export const usePrefs = (): Prefs => useSyncExternalStore(onPrefs, prefs, prefs)
