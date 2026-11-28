import { beforeEach, expect, test, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
})

beforeEach(() => {
  store.clear()
  vi.resetModules()
})

const load = () => import('./prefs.ts')

test('по умолчанию: 20 новых, 10 карточек, все подачи, «послушать», голос устройства, тема авто, подсказки клавиш', async () => {
  const { prefs } = await load()
  expect(prefs()).toEqual({ perDay: 20, size: 10, vary: ['phrase', 'board'], say: true, voice: '', scheme: 'auto', keys: true })
})

test('значение не из списка или испорченная запись — по умолчанию', async () => {
  store.set('satzbau.prefs', JSON.stringify({ perDay: 25, size: 15, vary: ['board', 'x'], scheme: 'sepia', say: 'no' }))
  expect((await load()).prefs()).toMatchObject({ perDay: 20, size: 15, vary: ['board'], scheme: 'auto', say: true })
  vi.resetModules()
  store.set('satzbau.prefs', '{')
  expect((await load()).prefs().perDay).toBe(20)
})

test('сохраняется и читается заново', async () => {
  const { setPref } = await load()
  setPref('perDay', 30)
  setPref('vary', [])
  vi.resetModules()
  expect((await load()).prefs()).toMatchObject({ perDay: 30, vary: [] })
})
