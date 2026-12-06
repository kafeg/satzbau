// Разделы «Курс», «Тренажёр», «Прогресс», «Настройки»: на телефоне — панель внизу, на компьютере — значки в шапке (CSS по ширине).
export type Tab = 'course' | 'learn' | 'progress' | 'settings'

export function ProgressIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M5 19V11M12 19V5M19 19v-6" />
    </svg>
  )
}

export function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinejoin="round"
        d="M19.07 9.81L21.41 10.09L21.41 13.91L19.07 14.19L18.55 15.45L20 17.3L17.3 20L15.45 18.55L14.19 19.07L13.91 21.41L10.09 21.41L9.81 19.07L8.55 18.55L6.7 20L4 17.3L5.45 15.45L4.93 14.19L2.59 13.91L2.59 10.09L4.93 9.81L5.45 8.55L4 6.7L6.7 4L8.55 5.45L9.81 4.93L10.09 2.59L13.91 2.59L14.19 4.93L15.45 5.45L17.3 4L20 6.7L18.55 8.55Z"
      />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function CourseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M4 5h7v14H4zM13 5h7v14h-7z" />
    </svg>
  )
}

export function LearnIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M5 4h11l3 3v13H5z" />
      <path d="M9 11h6M9 15h6" />
    </svg>
  )
}

const TABS: [Tab, string, () => React.JSX.Element][] = [
  ['course', 'Курс', CourseIcon],
  ['learn', 'Тренажёр', LearnIcon],
  ['progress', 'Прогресс', ProgressIcon],
  ['settings', 'Настройки', GearIcon],
]

// точка на «Настройках» — есть новая версия (то же состояние обновления, что в «О приложении»)
export function Dot({ on }: { on: boolean }) {
  return on ? <i className="dot" aria-label="есть новая версия" /> : null
}

// значки шапки на компьютере (там панели разделов нет): «Прогресс» и «Настройки» с точкой новой версии
type Wide = { dot: boolean; onProgress: () => void; onSettings: () => void }
export function WideIcons({ dot, onProgress, onSettings }: Wide) {
  return (
    <>
      <button className="ico wide" onClick={onProgress} aria-label="Прогресс">
        <ProgressIcon />
      </button>
      <button className="ico wide" onClick={onSettings} aria-label="Настройки">
        <GearIcon />
        <Dot on={dot} />
      </button>
    </>
  )
}

export function TabBar({ tab, dot, onTab }: { tab: Tab; dot: boolean; onTab: (t: Tab) => void }) {
  return (
    <nav className="tabbar">
      {TABS.map(([t, title, Icon]) => (
        <button key={t} className={tab === t ? 'on' : ''} aria-current={tab === t} onClick={() => onTab(t)}>
          <span className="ic">
            <Icon />
            <Dot on={dot && t === 'settings'} />
          </span>
          {title}
        </button>
      ))}
    </nav>
  )
}
