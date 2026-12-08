// Рамка урока (docs/app.md): полоса, счётчик, метка, панель ответа, «Дальше», Enter и Escape.
// Вопрос рисует подача из общих частей ui/answer; упражнение даёт им только данные (viewOf).
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Result, type Step, arrange, fieldOf, questions, results } from '../core/lesson.ts'
import { type How, askOf, ipaOf, speaks, texted, writes } from '../core/types.ts'
import { type Lesson as L, answer, count, current, next, swap } from '../core/run.ts'
import { bare, gapOf } from '../core/text.ts'
import type { Module, Section as S } from '../core/course.ts'
import type { Answer } from '../core/types.ts'
import type { Data } from '../store/db.ts'
import { AnswerInput } from './answer/AnswerInput.tsx'
import { AnswerPanel } from './answer/AnswerPanel.tsx'
import { AnswerVoice } from './answer/AnswerVoice.tsx'
import { Board } from './answer/Board.tsx'
import { Choices } from './answer/Choices.tsx'
import { Example } from './answer/Example.tsx'
import { PhrasePrompt } from './answer/PhrasePrompt.tsx'
import { IpaPrompt, ListenPrompt, RuPrompt } from './answer/Prompts.tsx'
import { Say, SayTip } from './answer/Say.tsx'
import { WordFacts } from './answer/WordFacts.tsx'
import { WordPrompt } from './answer/WordPrompt.tsx'
import { Section } from './course/Section.tsx'
import { viewOf } from './exercises/index.ts'
import { release } from './listen.ts'

// «3 / 15» по карточкам, у раскладки «3–8 / 15»; потом «повтор 1 / 2» по вернувшимся ошибкам
function counter(l: L): string {
  const c = count(l)
  const at = c.from === c.to ? `${c.from}` : `${c.from}–${c.to}`
  return `${c.retry ? 'повтор ' : ''}${at} / ${c.total}`
}

// Один признак подачи на весь экран ответа: несут ли кнопки ответ после ответа. Несут («ты», «верно»: основная,
// во фразе; поле письма — тоже) — панель разбора под ними; не несут (раскладка: гаснут все) — кнопки уходят, панель встаёт на их место
// и берёт остаток экрана, «Дальше» всегда внизу — и без ошибок (docs/app.md, «Экран ответа»)
const KEEP: Record<How, boolean> = {
  word: true, phrase: true, board: false, ru: true, listen: true, ipa: true, intro: true,
  'word+write': true, 'phrase+write': true, 'word+speak': true, 'phrase+speak': true, 'ru+write': true, 'ru+speak': true, 'listen+write': true,
}

function tagOf(step: Step): [string, boolean] {
  if (askOf(step.how) === 'intro') return [viewOf(step.cards[0]!.ex).meet?.tag(step.cards[0]!.word) ?? 'новое слово', true]
  // вопрос после знакомства: слову ещё ни разу не отвечали
  if (step.retry) return step.cards[0]!.fresh ? ['новое', true] : ['ещё раз', false]
  if (step.how === 'board') return [`повтор · ${viewOf(step.cards[0]!.ex).board?.tag(step.cards.length) ?? ''}`, false]
  return step.cards[0]!.fresh ? ['новое', true] : ['повтор', false]
}

// as — ответы по строкам шага (questions), res — по карточкам
type Given = { as: unknown[]; res: Result[] }
// why — раздел курса, который объясняет элемент (docs/course.md, «Ссылка из ответа»): после ошибки под разбором — ссылка
type Why = (id: string) => { module: Module; section: S; i: number } | null
type Props = { data: Data; lesson: L; where: (wordId: string) => string; why: Why; onRecord: (a: Answer) => void; onDone: (l: L) => void; onClose: () => void }

export function Lesson({ data, lesson: first, where, why, onRecord, onDone, onClose }: Props) {
  const [lesson, setLesson] = useState(first)
  // раздел листом поверх урока: id элемента, из ответа на который пришли
  const [sheet, setSheet] = useState<string | null>(null)
  const [given, setGiven] = useState<Given | null>(null)
  // письмом: написанное и поле — одно на весь урок (AnswerInput, «Дальше» ставит в него курсор)
  const [typed, setTyped] = useState('')
  const field = useRef<HTMLInputElement>(null)
  // голосом: что услышано целиком («Du fährst.»); засчитывается форма из него — в typed
  const [heard, setHeard] = useState('')
  // микрофон открыт на весь урок (ui/listen.ts) — закрыт с концом урока
  useEffect(() => release, [])
  const step = current(lesson)

  const onAnswer = useCallback(
    (as: unknown[]) => {
      if (given || !step) return
      const res = results(step, as)
      setGiven({ as, res })
      // клавиатура уходит: разбор виден целиком
      field.current?.blur()
      setLesson(answer(lesson, res.map((r) => r.ok), res.map((r) => r.q)))
      if (step.retry) return
      const t = Date.now()
      for (const r of res) onRecord({ t, ex: r.card.ex.id, word: r.card.word.id, ok: r.ok ? 1 : 0, given: r.given, how: step.how })
    },
    [given, step, lesson, onRecord],
  )

  // знакомство: «Дальше» — ответ (lesson.results), карточка уходит в конец урока вопросом, панели разбора нет
  const meet = useCallback(() => {
    if (!step) return
    const res = results(step, [])
    const t = Date.now()
    for (const r of res) onRecord({ t, ex: r.card.ex.id, word: r.card.word.id, ok: 0, given: r.given, how: step.how })
    const l = next(answer(lesson, res.map((r) => r.ok)))
    setLesson(l)
    if (writes(l.steps[l.i]!.how)) field.current?.focus()
  }, [step, lesson, onRecord])
  const intro = !!step && askOf(step.how) === 'intro'

  const go = useCallback(() => {
    if (!given) return
    const l = next(lesson)
    setGiven(null)
    setTyped('')
    setHeard('')
    if (l.i >= l.steps.length) return onDone(l)
    setLesson(l)
    // курсор — в том же нажатии: иначе iPhone не откроет клавиатуру
    if (writes(l.steps[l.i]!.how)) field.current?.focus()
  }, [given, lesson, onDone])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // открыт раздел: Escape закрывает его, урок ждёт
      if (sheet !== null) {
        if (e.key === 'Escape') setSheet(null)
        return
      }
      if ((e.key === 'Enter' || e.key === ' ') && (given || intro)) {
        e.preventDefault()
        if (given) go()
        else meet()
      } else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [given, intro, go, meet, onClose, sheet])

  const card = step?.cards[0]
  const cloze = useMemo(() => (card && step && askOf(step.how) === 'phrase' ? data.cloze(card.word.id, fieldOf(card)) : null), [data, card, step])
  if (!step || !card) return null
  const view = viewOf(card.ex)
  const [label, isNew] = tagOf(step)
  const tag = <span className={`tag ${isNew ? 'new' : ''}`}>{label}</span>
  // строки шага: у раскладки из слов — карточки, у «все лица» — вопросы одной карточки; у остальных — одна
  const qs = questions(step)
  // порядок вариантов на этот показ (Step.mix): у спряжения место кнопки иначе выдавало бы лицо
  const optionsOf = (k: number) => arrange(view.options(qs[k]!.card.word, qs[k]!.q, step.how, step.mix, cloze), step.mix)
  const options = optionsOf(0)
  // в разборе: у одной карточки — она сама, у раскладки из слов — только ошибочные; ответы и вопрос — из results
  const shown = given ? given.res.filter((r) => step.cards.length === 1 || !r.ok) : []
  const pick = (i: number) => onAnswer([options[i]!.a])
  const write = writes(step.how)
  const voice = speaks(step.how)
  // ответ карточки: кнопкой — как есть, письмом и голосом — написанное или сказанное, прочитанное упражнением (Exercise.text)
  const mine = given ? (texted(step.how) ? given.res[0]!.got[0] : given.as[0]) : null
  // письмом и голосом: верное написание для показа — та форма, что прочитана из ответа (faehrst → fährst, «die Bücher» →
  // Bücher: тот же key у Exercise.text.read), иначе первая (Exercise.text.forms)
  const tx = texted(step.how) ? card.ex.text : undefined
  const forms = tx ? tx.forms(card.word, card.q, step.how) : []
  const keyOf = (t: string) => (tx ? card.ex.key(tx.read(card.word, t, card.q, step.how)) : t)
  // верно, но написанного нет среди верных форм карточки — это другое слово того же значения: рядом то, какое ждали (also)
  const hit = forms.find((f) => keyOf(f) === keyOf(typed))
  const ok = !!given && texted(step.how) && given.res[0]!.ok
  const done = given && texted(step.how) ? { ok, right: ok ? (hit ?? typed.trim()) : forms[0]!, ...(ok && !hit ? { also: forms[0]! } : {}) } : null
  // сказано: во фразе — вся фраза или форма, засчитывается слово на месте пропуска; без знаков препинания
  const said = (h: string) => {
    const t = cloze ? gapOf(cloze.de, cloze.gap, h) : bare(h)
    setHeard(h)
    setTyped(t)
    onAnswer([t])
  }
  const at = (a: unknown) => options.findIndex((o) => card.ex.key(o.a) === card.ex.key(a))
  const board = step.how === 'board' ? view.board : undefined
  const keep = KEEP[step.how]
  const ask = askOf(step.how)
  const w = card.word
  // транскрипция под словом — когда на экране само слово, у которого она есть (у «sich freuen» — нет: она у freuen)
  const ipa = view.title(w) === w.lemma ? ipaOf(w) : null
  // знакомство — слово с переводом целиком; в вопросе перевод — только если он не ответ (View.gloss); своя карточка
  // упражнения (View.prompt) — вместо общей
  const prompt = view.prompt ? (
    <Fragment key={lesson.i}>{view.prompt(w, card.q, step.how, mine)}</Fragment>
  ) : intro ? (
    <WordPrompt lemma={view.title(w)} ru={w.ru} art={view.art(w, null)} ask={null} ipa={ipa} />
  ) : cloze && view.phrase ? (
    <PhrasePrompt cloze={cloze} fill={mine === null ? null : view.phrase.fill(w, mine)} cue={view.phrase.cue(w)} who={view.phrase.who?.(w, card.q)} />
  ) : ask === 'ru' ? (
    <RuPrompt ru={w.ru ?? ''} />
  ) : ask === 'ipa' && !given ? (
    <IpaPrompt ipa={ipaOf(w) ?? ''} />
  ) : ask === 'listen' && !given ? (
    <ListenPrompt key={lesson.i} text={view.said(w, null)} />
  ) : (
    <WordPrompt lemma={view.title(w)} ru={given || !view.gloss ? w.ru : view.gloss(w)} art={view.art(w, mine)} ask={view.ask(w, card.q, mine, step.how)} strong={!!card.q} ipa={ipa} />
  )
  const facts = intro ? view.facts(w, [], card.q, step.how) : null

  return (
    <div className={`lesson ${board ? 'boarding' : ''}`}>
      <header className="bar">
        <button className="close" aria-label="Закрыть урок" onClick={onClose}>
          ×
        </button>
        <div className="progress" aria-hidden>
          <i style={{ width: `${count(lesson).share * 100}%` }} />
        </div>
        <span className="count">{counter(lesson)}</span>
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
              <WordPrompt lemma={view.title(card.word)} ru={card.word.ru} art={null} ask={null} />
            )
          }
          rows={qs.map((x) => board.row(x.card.word, x.q))}
          subs={qs.map((x) => board.sub(x.card.word))}
          place={board.place}
          options={options}
          right={(k, i) => qs[k]!.card.ex.check(qs[k]!.card.word, optionsOf(k)[i]!.a, step.how)}
          done={!!given}
          keep={keep}
          said={qs.map((x) => board.said(x.card.word, x.q)).join(', ')}
          onAnswer={(picks) => onAnswer(picks.map((i, k) => optionsOf(k)[i]!.a))}
        />
      ) : (
        <>
          <section className="word">
            {tag}
            {prompt}
            {/* «послушать» — одна, в углу карточки и только после ответа (у знакомства — сразу): фраза с ответом или формы */}
            {(given || intro) && <Say text={cloze ? cloze.de : view.said(w, mine, card.q)} />}
          </section>
          {intro ? (
            <AnswerPanel ok={null} onNext={meet}>
              {view.meet?.panel(w) ?? <Example data={data} wordId={w.id} field={facts!.example} mark={facts!.mark} />}
            </AnswerPanel>
          ) : write ? (
            <AnswerInput text={typed} onText={setTyped} onCheck={() => onAnswer([typed])} done={done} field={field} hint={view.hint?.(w)} />
          ) : voice ? (
            // «ответить письмом» — та же карточка подачей письмом (run.swap); в журнал — подача, которой ответили
            <AnswerVoice key={lesson.i} onSaid={said} onWrite={() => setLesson(swap(lesson))} done={done && { ...done, heard: bare(heard) }} />
          ) : (!given || keep) && (
            <Choices
              key={lesson.i}
              options={options}
              chosen={mine === null ? null : at(mine)}
              // верный ответ засчитан — это нажатая; иначе первая подходящая (у слова с двумя родами верен любой)
              right={mine === null ? null : given!.res[0]!.ok ? at(mine) : options.findIndex((o) => card.ex.check(card.word, o.a, step.how))}
              onPick={pick}
            />
          )}
          {!given && <p className="where">{where(card.word.id)}</p>}
        </>
      )}

      {given && (
        <AnswerPanel ok={given.res.every((r) => r.ok)} fill={!keep} onNext={go}>
          {shown.map((r) => (
            <WordFacts
              key={r.card.word.id}
              view={viewOf(r.card.ex)}
              // подсказка правила — по вопросу разбора
              field={fieldOf({ ...r.card, q: r.q })}
              word={r.card.word}
              got={r.got}
              q={r.q}
              how={step.how}
              data={data}
              phrase={cloze}
            />
          ))}
          {shown
            .filter((r) => !r.ok)
            .flatMap((r) => {
              const w = why(r.card.word.id)
              return w ? [[r.card.word.id, w] as const] : []
            })
            .slice(0, 1)
            .map(([id, w]) => (
              <button key={id} className="why-link" onClick={() => setSheet(id)}>
                <span>
                  <small>почему так</small>
                  <b>
                    Модуль {w.module.n} · {w.section.title}
                  </b>
                </span>
                <span className="chev" aria-hidden>
                  ›
                </span>
              </button>
            ))}
        </AnswerPanel>
      )}
      {sheet !== null && <Sheet id={sheet} why={why} data={data} onBack={() => setSheet(null)} />}
      {/* под панелью, один раз за всё время — после первого «послушать» */}
      {given && <SayTip />}
    </div>
  )
}

function Sheet({ id, why, data, onBack }: { id: string; why: Why; data: Data; onBack: () => void }) {
  const w = why(id)
  const words = useMemo(() => new Map(data.words.map((x) => [x.id, x])), [data])
  if (!w) return null
  return (
    <>
      <div className="dim-bg" onClick={onBack} />
      <div className="over" role="dialog" aria-label={w.section.title}>
        <div className="top">
          <button onClick={onBack}>‹ К ответу</button>
          <span>
            Модуль {w.module.n} · {w.module.title}
          </span>
        </div>
        <Section s={w.section} n={w.i + 1} words={words} hit={id} />
      </div>
    </>
  )
}
