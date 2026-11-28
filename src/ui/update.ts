// Обновление (docs/app.md, «Обновление»): проверка — маленький version.json, по кнопке или сама, если включено в
// настройках, не чаще раза в сутки; скачивание и установка — только по кнопке «Обновить», с прогрессом, потом
// перезагрузка. Состояние одно на всё приложение: из него и бейдж, и «О приложении».
import { useCallback, useEffect, useState } from 'react'
import { type Remote, check as fetchVersion, install, size } from '../store/offline.ts'
import { prefs, setPref, usePrefs } from './prefs.ts'

export type Update =
  | { k: 'idle' | 'checking' | 'latest' | 'failed' }
  | { k: 'ready'; remote: Remote; bytes: number }
  | { k: 'installing'; got: number; total: number }

const DAY = 86_400_000
const HOUR = 3_600_000

// пора ли проверить самим: включено и с прошлой проверки прошли сутки
export const due = (auto: boolean, checked: number, now: number): boolean => auto && now - checked >= DAY

// версия прошлого запуска: другая — один раз «Обновлено до …» внизу главной
const before = prefs().version
if (before !== __VERSION__) setPref('version', __VERSION__)
const fresh = before !== '' && before !== __VERSION__

// home — на экране главная: строка «Обновлено» — только там и до первого ухода с неё
export function useUpdate(home: boolean) {
  const [state, setState] = useState<Update>({ k: 'idle' })
  const [updated, setUpdated] = useState(fresh)
  const auto = usePrefs().autoCheck

  const check = useCallback(async () => {
    setState({ k: 'checking' })
    try {
      const remote = await fetchVersion()
      setPref('checked', Date.now())
      setState(remote.version === __VERSION__ ? { k: 'latest' } : { k: 'ready', remote, bytes: await size(remote) })
    } catch {
      setState({ k: 'failed' })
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

  useEffect(() => {
    if (!home) setUpdated(false)
  }, [home])

  const apply = async () => {
    if (state.k !== 'ready') return
    try {
      await install(state.remote, (got, total) => setState({ k: 'installing', got, total }))
      location.reload()
    } catch {
      setState({ k: 'failed' })
    }
  }

  return { state, updated: updated ? __VERSION__ : null, check: () => void check(), apply: () => void apply() }
}
