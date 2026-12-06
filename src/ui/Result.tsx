import type { Lesson } from '../core/run.ts'
import { cards as all, asked, firstTry, fresh } from '../core/run.ts'
import { type Memory, dueIn } from '../core/srs.ts'
import { when } from '../core/text.ts'
import { viewOf } from './exercises/index.ts'

// onMore нет — урок курса: после него только «Готово» (к модулю)
type Props = { lesson: Lesson; mem: Memory; now: number; onMore?: () => void; onHome: () => void }

export function Result({ lesson, mem, now, onMore, onHome }: Props) {
  const cards = all(lesson)
  const days = (c: (typeof cards)[number]) => dueIn(mem, c.ex.id, c.word.id, now) ?? 0
  const plan = new Map<number, number>()
  for (const c of cards) plan.set(days(c), (plan.get(days(c)) ?? 0) + 1)
  return (
    <main className="home result">
      <h1>Урок готов</h1>
      {/* знакомства — не вопросы: в счёте их нет; урок из одних знакомств — без счёта */}
      {asked(lesson).length > 0 && (
        <p className="score">
          <b>{firstTry(lesson)}</b> из {asked(lesson).length} <span className="sub">с первого раза</span>
        </p>
      )}
      {fresh(lesson).length > 0 && (
        <div>
          {/* новое — слова, буквы, правила: у знакомства без вопроса показа (у клетки правила — её название, а не фраза) */}
          <div className="section">Новое</div>
          <p className="met">
            {fresh(lesson).map((c, i) => (
              <span key={c.word.id}>
                {i > 0 && ', '}
                {viewOf(c.ex).summary(c.word)}
              </span>
            ))}
          </p>
        </div>
      )}
      {lesson.wrong.length > 0 && (
        <div>
          <div className="section">Ошибки</div>
          <ul className="list">
            {lesson.wrong.map((c) => {
              return (
                <li key={`${c.ex.id} ${c.word.id}`} className="mistake">
                  <span className="what">
                    <span>{viewOf(c.ex).summary(c.word, c.q)}</span>
                    {c.word.ru && <span className="sub">{c.word.ru}</span>}
                  </span>
                  <span className="when">{when(days(c))}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div>
        <div className="section">Следующие повторы</div>
        <div className="plan">
          {[...plan].sort((a, b) => a[0] - b[0]).map(([d, n]) => (
            <div key={d}>
              <b>{n}</b>
              {/* «через 16 дней» — в две строки: плитки узкие, а срок не обрезается */}
              <span>{when(d).replace('через ', 'через\n')}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="row">
        {onMore && (
          <button className="primary" onClick={onMore} autoFocus>
            Ещё урок
          </button>
        )}
        <button className={onMore ? 'secondary' : 'primary'} onClick={onHome} autoFocus={!onMore}>
          Готово
        </button>
      </div>
    </main>
  )
}
