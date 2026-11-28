// Слои docs/app.md: core — чистое ядро, store — браузер, ui — экраны.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [join(dir, e.name)] : [],
  )
}

const imports = (f: string) => [...readFileSync(f, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]!)

test('ядро не знает ни экранов, ни браузера', () => {
  const bad = files('src/core').flatMap((f) =>
    imports(f).filter((i) => /\/(store|ui)\//.test(i) || /^(react|sql\.js)/.test(i)).map((i) => `${f}: ${i}`),
  )
  const browser = files('src/core').filter((f) => /\b(window|document|indexedDB|localStorage|navigator)\b/.test(readFileSync(f, 'utf8')))
  expect([...bad, ...browser]).toEqual([])
})

test('хранилище не знает экранов', () => {
  const bad = files('src/store').flatMap((f) => imports(f).filter((i) => /\/ui\/|^react/.test(i)).map((i) => `${f}: ${i}`))
  expect(bad).toEqual([])
})

test('SQL — только в store/db.ts, IndexedDB — только в store/journal.ts, кэш версии — только в store/offline.ts', () => {
  const all = [...files('src/core'), ...files('src/store'), ...files('src/ui')]
  const sql = all.filter((f) => imports(f).some((i) => /^sql\.js/.test(i)) && !f.endsWith('store/db.ts'))
  const idb = all.filter((f) => /\bindexedDB\b/.test(readFileSync(f, 'utf8')) && !f.endsWith('store/journal.ts'))
  // версия на устройстве: Cache API и service worker — только store/offline.ts (docs/app.md, «Обновление»)
  const sw = all.filter((f) => /\b(caches|serviceWorker)\b/.test(readFileSync(f, 'utf8')) && !f.endsWith('store/offline.ts'))
  expect([...sql, ...idb, ...sw]).toEqual([])
})

// docs/app.md, «Настройки»: одна точка правды — описание core/settings.ts, хранилище ui/prefs.ts
test('настройки: localStorage — только в ui/prefs.ts, значения по умолчанию — только в core/settings.ts', () => {
  const all = [...files('src/core'), ...files('src/store'), ...files('src/ui'), 'src/main.tsx']
  const text = (f: string) => readFileSync(f, 'utf8')
  const ls = all.filter((f) => /\b(localStorage|sessionStorage)\b/.test(text(f)) && !f.endsWith('ui/prefs.ts'))
  // значения по умолчанию и разбор хранилища берёт только ui/prefs.ts; остальные — prefs()/usePrefs() или параметр
  const defs = all.filter((f) => /\bDEFAULTS\b/.test(text(f)) && !f.endsWith('core/settings.ts'))
  const prefsOnly = all.filter((f) => /import \{[^}]*\bparse\b[^}]*\} from '[^']*core\/settings/.test(text(f)) && !f.endsWith('ui/prefs.ts'))
  expect({ ls, defs, prefsOnly }).toEqual({ ls: [], defs: [], prefsOnly: [] })
})

test('настройки: ядро получает их параметрами без своих значений по умолчанию', async () => {
  const { overview, build, steps } = await import('./core/lesson.ts')
  // Function.length — число параметров до первого со значением по умолчанию
  expect([overview.length, build.length, steps.length]).toEqual([5, 3, 5])
})
