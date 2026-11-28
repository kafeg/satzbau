import { beforeEach, expect, test, vi } from 'vitest'
import { DEFAULTS } from '../core/settings.ts'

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

test('пусто — значения по умолчанию из описания', async () => {
  expect((await load()).prefs()).toEqual(DEFAULTS)
})

test('испорченная запись — значения по умолчанию', async () => {
  store.set('satzbau.prefs', '{')
  expect((await load()).prefs()).toEqual(DEFAULTS)
})

test('сохраняется одним ключом и читается заново', async () => {
  const { setPref } = await load()
  setPref('perDay', 30)
  setPref('vary', [])
  vi.resetModules()
  expect((await load()).prefs()).toMatchObject({ perDay: 30, vary: [] })
  expect([...store.keys()]).toEqual(['satzbau.prefs'])
})

test('старые ключи уровня, темы, подсказки и версии читаются, если их нет в общем', async () => {
  store.set('satzbau.level', 'A2')
  store.set('satzbau.theme', 'essen')
  store.set('satzbau.said', '1')
  store.set('satzbau.version', '0.2.229')
  expect((await load()).prefs()).toMatchObject({ level: 'A2', topic: 'essen', said: true, version: '0.2.229' })
})
