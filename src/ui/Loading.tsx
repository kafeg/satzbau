// Первая загрузка базы (docs/app.md, «Экраны»): полоса, «3,1 из 8,9 МБ · 35 %». Размер неизвестен — полоса
// бежит без процентов и пишет только скачанное: цифр, которых нет, не показываем.
import { Art } from './answer/Art.tsx'

const mb = (n: number) => (n / 1e6).toFixed(1).replace('.', ',')

export function Loading({ got, total }: { got: number; total: number | null }) {
  const pct = total ? Math.min(100, Math.round((got / total) * 100)) : null
  return (
    <main className="home load">
      <h1>
        <Art g="m" /> Satzbau
      </h1>
      <p className="sub">
        Загружаю базу: <b>{pct === null ? `${mb(got)} МБ` : `${mb(got)} из ${mb(total!)} МБ · ${pct} %`}</b>
      </p>
      <div className={`pbar ${pct === null ? 'run' : ''}`} role="progressbar" aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
        <i style={pct === null ? undefined : { width: `${pct}%` }} />
      </div>
      <p className="sub">Один раз: потом приложение работает без сети.</p>
    </main>
  )
}
