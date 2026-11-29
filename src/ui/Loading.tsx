// Первая загрузка и обновление по кнопке (docs/app.md, «Экраны»): полоса, «3,1 из 8,9 МБ · 35 %». Размер неизвестен —
// полоса бежит без процентов и пишет только скачанное: цифр, которых нет, не показываем.
import { mb } from '../core/text.ts'
import { Art } from './answer/Art.tsx'

// onCancel — обновление можно отменить: текущая версия остаётся
type Props = { got: number; total: number | null; what?: string; note?: string; onCancel?: () => void }

export function Loading({ got, total, what = 'Загружаю базу', note = 'Один раз: потом приложение работает без сети.', onCancel }: Props) {
  const pct = total ? Math.min(100, Math.round((got / total) * 100)) : null
  return (
    <main className="home load">
      <h1>
        <Art g="m" /> Satzbau
      </h1>
      <p className="sub">
        {what}: <b>{pct === null ? `${mb(got)} МБ` : `${mb(got)} из ${mb(total!)} МБ · ${pct} %`}</b>
      </p>
      <div className={`pbar ${pct === null ? 'run' : ''}`} role="progressbar" aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
        <i style={pct === null ? undefined : { width: `${pct}%` }} />
      </div>
      <p className="sub">{note}</p>
      {onCancel && (
        <button className="btn2" onClick={onCancel}>
          Отмена
        </button>
      )}
    </main>
  )
}
