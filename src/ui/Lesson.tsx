// Рамка урока (docs/app.md): полоса, счётчик, метка, панель ответа, «Дальше», Enter и Escape.
// Вопрос рисует подача из общих частей ui/answer; упражнение даёт им только данные (VIEWS).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { type Result, type Step, fieldOf, questions, results } from '../core/lesson.ts'
import type { How } from '../core/types.ts'
import { type Lesson as L, answer, current, next } from '../core/run.ts'
import type { Answer } from '../core/types.ts'
import type { Data } from '../store/db.ts'
import { AnswerPanel } from './answer/AnswerPanel.tsx'
import { Board } from './answer/Board.tsx'
import { Choices } from './answer/Choices.tsx'
import { PhrasePrompt } from './answer/PhrasePrompt.tsx'
import { Say, SayTip } from './answer/Say.tsx'
import { WordFacts } from './answer/WordFacts.tsx'
import { WordPrompt } from './answer/WordPrompt.tsx'
import { viewOf } from './exercises/index.ts'

// «3 / 10» по основным шагам, потом «повтор 1 / 2» по вернувшимся ошибкам
function count(l: L): string {
  const base = l.steps.filter((s) => !s.retry).length
  return l.i < base ? `${l.i + 1} / ${base}` : `повтор ${l.i - base + 1} / ${l.steps.length - base}`
}

// Один признак подачи на весь экран ответа: несут ли кнопки ответ после ответа. Несут («ты», «верно»: основная,
// во фразе) — панель разбора под ними; не несут (раскладка: гаснут все) — кнопки уходят, панель встаёт на их место
// и берёт остаток экрана, «Дальше» всегда внизу — и без ошибок (docs/app.md, «Экран ответа»)
const KEEP: Record<How, boolean> = { word: true, phrase: true, board: false }

function tagOf(step: Step): [string, boolean] {
  if (step.retry) return ['ещё раз', false]
  if (step.how === 'board') return [`повтор · ${viewOf(step.cards[0]!.ex.id).board!.tag(step.cards.length)}`, false]
  return step.cards[0]!.fresh ? ['новое', true] : ['повтор', false]
}

// as — ответы по строкам шага (questions), res — по карточкам
type Given = { as: unknown[]; res: Result[] }
type Props = { data: Data; lesson: L; where: (wordId: string) => string; onRecord: (a: Answer) => void; onDone: (l: L) => void; onClose: () => void }

export function Lesson({ data, lesson: first, where, onRecord, onDone, onClose }: Props) {
  const [lesson, setLesson] = useState(first)
  const [given, setGiven] = useState<Given | null>(null)
  const step = current(lesson)

  const onAnswer = useCallback(
    (as: unknown[]) => {
      if (given || !step) return
      const res = results(step, as)
      setGiven({ as, res })
      setLesson(answer(lesson, res.map((r) => r.ok), res.map((r) => r.q)))
      if (step.retry) return
      const t = Date.now()
      for (const r of res) onRecord({ t, ex: r.card.ex.id, word: r.card.word.id, ok: r.ok ? 1 : 0, given: r.given, how: step.how })
    },
    [given, step, lesson, onRecord],
  )

  const go = useCallback(() => {
    if (!given) return
    const l = next(lesson)
    setGiven(null)
    if (l.i >= l.steps.length) onDone(l)
    else setLesson(l)
  }, [given, lesson, onDone])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.key === 'Enter' || e.key === ' ') && given) {
        e.preventDefault()
        go()
      } else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [given, go, onClose])

  const card = step?.cards[0]
  const cloze = useMemo(() => (card && step?.how === 'phrase' ? data.cloze(card.word.id, fieldOf(card)) : null), [data, card, step?.how])
  if (!step || !card) return null
  const view = viewOf(card.ex.id)
  const [label, isNew] = tagOf(step)
  const tag = <span className={`tag ${isNew ? 'new' : ''}`}>{label}</span>
  // строки шага: у раскладки из слов — карточки, у «все лица» — вопросы одной карточки; у остальных — одна
  const qs = questions(step)
  const optionsOf = (k: number) => view.options(qs[k]!.card.word, qs[k]!.q)
  const options = optionsOf(0)
  // в разборе: у одной карточки — она сама, у раскладки из слов — только ошибочные; ответы карточки — её неверные
  // строки, а если все верны — все
  const shown = given
    ? given.res
        .filter((r) => step.cards.length === 1 || !r.ok)
        .map((r) => {
          const all = qs.map((x, k) => [x, given.as[k]] as const).filter(([x]) => x.card === r.card).map(([, a]) => a)
          const bad = all.filter((a) => !r.card.ex.check(r.card.word, a as never))
          return [r.card, bad.length > 0 ? bad : all] as const
        })
    : []
  const pick = (i: number) => onAnswer([options[i]!.a])
  const mine = given ? (given.as[0] as never) : null
  const at = (a: never) => options.findIndex((o) => card.ex.key(o.a) === card.ex.key(a))
  const board = step.how === 'board' ? view.board : undefined
  const keep = KEEP[step.how]

  return (
    <div className={`lesson ${board ? 'boarding' : ''}`}>
      <header className="bar">
        <button className="close" aria-label="Закрыть урок" onClick={onClose}>
          ×
        </button>
        <div className="progress" aria-hidden>
          <i style={{ width: `${(lesson.i / lesson.steps.length) * 100}%` }} />
        </div>
        <span className="count">{count(lesson)}</span>
      </header>

      {board ? (
        // строки — вопросы шага; подписи вариантов одни на все строки (у рода — der, die, das; у «все лица» — формы глагола)
        <Board
          key={lesson.i}
          tag={tag}
          head={
            board.title ? (
              <>
                <div className="art-line" />
                <div className="q">{board.title}</div>
              </>
            ) : (
              <WordPrompt word={card.word} art={null} ask={null} />
            )
          }
          rows={qs.map((x) => board.row(x.card.word, x.q))}
          place={board.place}
          options={options}
          right={(k, i) => qs[k]!.card.ex.check(qs[k]!.card.word, optionsOf(k)[i]!.a)}
          done={!!given}
          keep={keep}
          said={qs.map((x) => board.said(x.card.word, x.q)).join(', ')}
          onAnswer={(picks) => onAnswer(picks.map((i, k) => optionsOf(k)[i]!.a))}
        />
      ) : (
        <>
          <section className="word">
            {tag}
            {cloze ? (
              <PhrasePrompt cloze={cloze} fill={mine === null ? null : view.phrase!.fill(card.word, mine)} cue={view.phrase!.cue(card.word)} />
            ) : (
              <WordPrompt word={card.word} art={view.art(card.word, mine)} ask={view.ask(card.word, card.q)} strong={!!card.q} />
            )}
            {/* «послушать» — одна, в углу карточки и только после ответа: фраза с ответом или показанные формы */}
            {given && <Say text={cloze ? cloze.de : view.said(card.word, mine)} />}
          </section>
          {(!given || keep) && (
            <Choices
              key={lesson.i}
              options={options}
              chosen={mine === null ? null : at(mine)}
              // верный ответ засчитан — это нажатая; иначе первая подходящая (у слова с двумя родами верен любой)
              right={mine === null ? null : given!.res[0]!.ok ? at(mine) : options.findIndex((o) => card.ex.check(card.word, o.a))}
              onPick={pick}
            />
          )}
          {!given && <p className="where">{where(card.word.id)}</p>}
        </>
      )}

      {given && (
        <AnswerPanel ok={given.res.every((r) => r.ok)} fill={!keep} onNext={go}>
          {shown.map(([c, got]) => (
            <WordFacts
              key={c.word.id}
              view={viewOf(c.ex.id)}
              // подсказка правила — по вопросу строки; у «все лица» — по первому неверному лицу
              field={fieldOf({ ...c, q: qs.find((x, k) => x.card === c && got.includes(given.as[k]))?.q ?? c.q })}
              word={c.word}
              got={got}
              data={data}
              phrase={!!cloze}
            />
          ))}
        </AnswerPanel>
      )}
      {/* под панелью, один раз за всё время — после первого «послушать» */}
      {given && <SayTip />}
    </div>
  )
}
