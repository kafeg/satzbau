// Обновление (docs/app.md, «Обновление»): проверка — маленький version.json, по кнопке или сама, если включено в
// настройках, не чаще раза в сутки; скачивание и установка — только по кнопке «Обновить», с прогрессом и отменой, потом
// перезагрузка. Состояние одно на всё приложение: из него и точка на «Настройках», и «О приложении».
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Remote, check as fetchVersion, install, size } from '../store/offline.ts'
import { prefs, setPref, usePrefs } from './prefs.ts'

export type Update =
  | { k: 'idle' | 'checking' | 'latest' }
  | { k: 'failed'; why: string }
  | { k: 'ready'; remote: Remote; bytes: number }
  | { k: 'installing'; got: number; total: number }

const DAY = 86_400_000
const HOUR = 3_600_000

// пора ли снова (не чаще раза в сутки): включено и с прошлого раза прошли сутки; часы ушли назад (прошлый раз «в будущем») —
// тоже пора. Так — автопроверка обновлений и повтор неудачной первой установки
export const due = (on: boolean, last: number, now: number): boolean => on && (now - last >= DAY || now < last)

// новее ли версия: 0.2.N сравнивается по числам; устаревший version.json на CDN не предлагает откат
export function newer(remote: string, mine: string): boolean {
  const a = remote.split('.').map(Number)
  const b = mine.split('.').map(Number)
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  return false
}

// версия прошлого запуска: другая — один раз «Обновлено до …» внизу главной
const before = prefs().version
if (before !== __VERSION__) setPref('version', __VERSION__)
const fresh = before !== '' && before !== __VERSION__

// home — на экране главная: строка «Обновлено» — только там и до первого ухода с неё
export function useUpdate(home: boolean) {
  const [state, setState] = useState<Update>({ k: 'idle' })
  const [updated, setUpdated] = useState(fresh)
  const auto = usePrefs().autoCheck
  const stop = useRef<AbortController | null>(null)

  const check = useCallback(async () => {
    setState({ k: 'checking' })
    try {
      const remote = await fetchVersion()
      setPref('checked', Date.now())
      setState(newer(remote.version, __VERSION__) ? { k: 'ready', remote, bytes: await size(remote) } : { k: 'latest' })
    } catch {
      setState({ k: 'failed', why: 'не удалось проверить: нет сети?' })
    }
  }, [])

  // сама — только если включено; раз в час смотрим, не прошли ли сутки (в сеть — только тогда)
  useEffect(() => {
    if (!auto) return
    const tick = () => due(prefs().autoCheck, prefs().checked, Date.now()) && void check()
    tick()
    const t = setInterval(tick, HOUR)
    return () => clearInterval(t)
  }, [auto, check])

  // ушёл с главной — строки больше нет: состояние правится при рендере, без лишнего прохода эффекта
  if (updated && !home) setUpdated(false)

  const apply = async () => {
    if (state.k !== 'ready') return
    const ready = state
    stop.current = new AbortController()
    try {
      await install(ready.remote, (got, total) => setState({ k: 'installing', got, total }), stop.current.signal)
      location.reload()
    } catch {
      // текущая версия цела: недокачанное удалено (store/offline.ts)
      setState(stop.current.signal.aborted ? ready : { k: 'failed', why: 'не удалось обновить — попробуй ещё раз; эта версия работает' })
    }
  }

  return {
    state,
    updated: updated ? __VERSION__ : null,
    check: () => void check(),
    apply: () => void apply(),
    cancel: () => stop.current?.abort(),
  }
}
