// Обновление без плашки (docs/app.md, «Обновление»): service worker качает новую версию в фоне, она встаёт сама в
// безопасный момент — на главной, пока её не трогали после открытия или после перерыва. Посреди урока — никогда.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { save, saved } from './prefs.ts'

export type Check = 'idle' | 'checking' | 'loading' | 'ready' | 'latest' | 'failed'
// перерыв: приложение было скрыто дольше
const BREAK = 5 * 60_000
const HOUR = 3_600_000

// версия прошлого запуска: другая — один раз «Обновлено до …» внизу главной
const before = saved('version')
save('version', __VERSION__)
const fresh = before !== null && before !== __VERSION__

// home — на экране главная: только там новая версия встаёт сама
export function useUpdate(home: boolean) {
  const reg = useRef<ServiceWorkerRegistration | null>(null)
  const [check, setCheck] = useState<Check>('idle')
  const [updated, setUpdated] = useState(fresh)
  // главную не трогали с открытия или с конца перерыва
  const rest = useRef(true)
  const [, wake] = useState(0)
  const at = useRef(home)
  at.current = home

  const watch = (w: ServiceWorker) => {
    setCheck('loading')
    w.addEventListener('statechange', () => w.state === 'redundant' && setCheck('failed'))
  }
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_, r) => {
      if (!r) return
      reg.current = r
      if (r.installing) watch(r.installing)
      r.addEventListener('updatefound', () => r.installing && watch(r.installing))
      setInterval(() => void r.update(), HOUR)
    },
  })

  useEffect(() => {
    let hidden = 0
    const vis = () => {
      if (document.hidden) hidden = Date.now()
      else if (hidden && Date.now() - hidden >= BREAK) {
        rest.current = true
        wake((n) => n + 1)
      }
    }
    // касание или клавиша на главной — человек начал что-то делать: не перезагружаем под рукой
    const touch = () => {
      if (at.current) rest.current = false
    }
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('pointerdown', touch, true)
    window.addEventListener('keydown', touch, true)
    return () => {
      document.removeEventListener('visibilitychange', vis)
      window.removeEventListener('pointerdown', touch, true)
      window.removeEventListener('keydown', touch, true)
    }
  }, [])

  useEffect(() => {
    if (ready && home && rest.current) void updateServiceWorker(true)
  })

  // ушёл с главной — строка «Обновлено» больше не показывается
  useEffect(() => {
    if (!home) setUpdated(false)
  }, [home])

  const recheck = useCallback(async () => {
    const r = reg.current
    if (!r) return setCheck('latest')
    setCheck('checking')
    try {
      await r.update()
    } catch {
      return setCheck('failed')
    }
    if (r.installing) watch(r.installing)
    else if (!r.waiting) setCheck('latest')
  }, [])

  return {
    check: ready ? ('ready' as Check) : check,
    updated: updated ? __VERSION__ : null,
    recheck: () => void recheck(),
    apply: () => void updateServiceWorker(true),
  }
}
