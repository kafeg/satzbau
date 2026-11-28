// Каждая настройка экрана меняет поведение: «послушать», голос, тема, подсказки клавиш. Занятие — core/lesson.test.ts,
// автопроверка обновлений — ui/update.test.ts. Браузерные объекты — заглушки: тесты идут в node.
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'

const store = new Map<string, string>()
const voice = (name: string, localService: boolean) => ({ name, lang: 'de-DE', localService, voiceURI: name })
const dataset: Record<string, string> = {}
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
vi.stubGlobal('speechSynthesis', { getVoices: () => [voice('Anna', true), voice('Markus', false)], addEventListener: () => {}, cancel: () => {}, speak: () => {} })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }))
vi.stubGlobal('document', { documentElement: { dataset }, body: {}, querySelectorAll: () => [] })
vi.stubGlobal('getComputedStyle', () => ({ backgroundColor: 'rgb(0, 0, 0)' }))

beforeEach(() => {
  store.clear()
  vi.resetModules()
})

test('«послушать» выключена — кнопки нет', async () => {
  const { Say } = await import('./answer/Say.tsx')
  const { setPref } = await import('./prefs.ts')
  expect(renderToStaticMarkup(<Say text="der Tisch" />)).toContain('class="say')
  setPref('say', false)
  expect(renderToStaticMarkup(<Say text="der Tisch" />)).toBe('')
})

test('голос: выбранный по имени, «авто» — немецкий на устройстве', async () => {
  const { current } = await import('./speech.ts')
  const { setPref } = await import('./prefs.ts')
  expect(current()?.name).toBe('Anna')
  setPref('voice', 'Markus')
  expect(current()?.name).toBe('Markus')
  setPref('voice', 'нет такого')
  expect(current()?.name).toBe('Anna')
})

test('тема и подсказки клавиш — атрибутами на <html>, и у них есть правила в стилях', async () => {
  const { look } = await import('./look.ts')
  const { setPref } = await import('./prefs.ts')
  look()
  expect(dataset).toMatchObject({ theme: 'auto', keys: 'on' })
  setPref('scheme', 'dark')
  setPref('keys', false)
  expect(dataset).toMatchObject({ theme: 'dark', keys: 'off' })
  const css = readFileSync('src/ui/styles.css', 'utf8')
  expect(css).toContain(":root[data-theme='dark'] {\n  color-scheme: dark;")
  expect(css).toContain(":root[data-theme='light'] {\n  color-scheme: light;")
  expect(css).toContain(":root[data-keys='off'] .choice kbd {\n  display: none;")
})
