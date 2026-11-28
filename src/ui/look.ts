// Вид по настройкам (docs/app.md, «Тёмная тема»): тема и подсказки клавиш — атрибутами на <html>, цвет панели
// браузера (theme-color) — фон страницы. Палитра — в styles.css: light-dark() по color-scheme; «авто» работает и до
// скрипта, через prefers-color-scheme.
import { onPrefs, prefs } from './prefs.ts'

const dark = matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const { scheme, keys } = prefs()
  const root = document.documentElement
  root.dataset.theme = scheme
  root.dataset.keys = keys ? 'on' : 'off'
  // цвет фона уже посчитан по теме — один источник с CSS; в «авто» он меняется вместе с системой
  const bg = getComputedStyle(document.body).backgroundColor
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg))
}

export function look() {
  apply()
  onPrefs(apply)
  dark.addEventListener('change', apply)
}
