// Варианты ответа и клавиши 1…N. После ответа: нажатая — зелёная (верно) или красная с подписью «ты»;
// при ошибке верная — зелёная пунктирная рамка с подписью «верно»; остальные приглушены (docs/app.md).
import { type CSSProperties, type ReactNode, useEffect } from 'react'
import { fitLen } from './fit.ts'

// tone — класс ответа в строке раскладки (Board); show — как нарисовать подпись, если не текстом; plain — русский текст,
// а не форма: обычным шрифтом, не моноширинным
export type Option = { label: string; tone?: string; show?: ReactNode; plain?: boolean }

// Столбцы — одно правило для всех упражнений, по самому длинному варианту: до 8 знаков — 3, до 12 — 2,
// длиннее — 1; четыре варианта — 2×2, а не 3 + 1; столбцов не больше вариантов (nicht, kein — два). small — в три
// столбца не влезает крупный шрифт (> 6 знаков).
export function layout(labels: string[]): { cols: number; small: boolean } {
  const n = Math.max(...labels.map((l) => [...l].length))
  const c = n <= 8 ? 3 : n <= 12 ? 2 : 1
  const cols = labels.length === 4 && c === 3 ? 2 : Math.min(c, labels.length)
  return { cols, small: cols === 3 && n > 6 }
}

// chosen — нажатая (null — ответа ещё нет), right — верная
type Props = { options: Option[]; chosen: number | null; right: number | null; onPick: (i: number) => void }

export function Choices({ options, chosen, right, onPick }: Props) {
  const done = chosen !== null
  useEffect(() => {
    if (done) return
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const i = Number(e.key) - 1
      if (Number.isInteger(i) && i >= 0 && i < options.length) onPick(i)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [done, options.length, onPick])
  const { cols, small } = layout(options.map((o) => o.label))
  const ok = done && chosen === right
  return (
    <div className={`choices ${small ? 'small' : ''} ${cols === 1 ? 'one' : ''}`} style={{ '--cols': cols, '--len': fitLen(options.map((o) => o.label)) } as CSSProperties}>
      {options.map((o, i) => {
        const cls = !done ? '' : i === chosen ? `me ${ok ? 'ok' : 'bad'}` : i === right ? 'right' : 'dim'
        const cap = !done || ok ? null : i === chosen ? 'ты' : i === right ? 'верно' : null
        return (
          // фокус не остаётся на кнопке: иначе Enter и пробел в раскладке повторяли бы ответ в следующую строку
          <button key={i} className={`choice ${o.plain ? 'plain' : 'mono'} ${cls}`} disabled={done} onClick={(e) => (e.currentTarget.blur(), onPick(i))}>
            <span>{o.show ?? o.label}</span>
            {cap && <span className="cap">{cap}</span>}
            <kbd>{i + 1}</kbd>
          </button>
        )
      })}
    </div>
  )
}
