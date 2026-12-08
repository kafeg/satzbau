// Подготовка модуля (docs/course.md, «Подготовка»): буквы и сочетания сеткой — нажатая звучит и показывает карточку
// знакомства «Алфавита»; слова и фразы списками по разделам — немецкое, IPA, перевод, пример, по нажатию звук;
// «Слушать всё подряд». Что рисовать у элемента — экран его входа (View: summary, said, facts, prompt, meet).
import { useEffect, useMemo, useRef, useState } from 'react'
import { type Module, prep } from '../../core/course.ts'
import { type Word, ipaOf } from '../../core/types.ts'
import type { Data } from '../../store/db.ts'
import { Example } from '../answer/Example.tsx'
import { Say, SayRow } from '../answer/Say.tsx'
import type { AnyView } from '../answer/view.ts'
import { SCREENS } from '../exercises/index.ts'
import { say, stop, useGerman } from '../speech.ts'

type Props = { module: Module; words: Map<string, Word>; data: Data; onBack: () => void }

// экран входа элемента: слово — «Слова», буква — «Алфавит», фраза — «Готовые фразы»
const entry = (w: Word): AnyView | undefined => SCREENS.find((s) => s.ex.entry && s.ex.fits(w))?.view
// сетка — по алфавиту: буквы A–Z, Ä, Ö, Ü, ß, потом сочетания в порядке модуля
const ABC = 'abcdefghijklmnopqrstuvwxyzäöüß'
const place = (w: Word | undefined, i: number) =>
  w?.pos === 'letter' && w.glyph ? ABC.indexOf(w.lemma) : ABC.length + i
// пауза между элементами «всё подряд», мс
const PAUSE = 700

function Item({ w, v, data, on }: { w: Word; v: AnyView; data: Data; on: boolean }) {
  const f = v.facts(w, [], undefined, 'intro')
  const ipa = ipaOf(w)
  return (
    <li id={`prep-${w.id}`} className={on ? 'on' : ''}>
      <SayRow text={v.said(w, null)}>
        <span className="prep-tx">
          <span className="prep-de">{v.summary(w)}</span>
          {ipa && <span className="prep-ipa">{ipa}</span>}
          <span className="prep-ru">{w.ru}</span>
        </span>
      </SayRow>
      <Example data={data} wordId={w.id} field={f.example} mark={f.mark} />
    </li>
  )
}

export function Prep({ module: m, words, data, onBack }: Props) {
  const german = useGerman()
  const p = useMemo(() => prep(m, (id) => words.get(id)?.pos === 'letter'), [m, words])
  const grid = useMemo(
    () =>
      p.letters
        .map((id, i) => [id, place(words.get(id), i)] as const)
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id),
    [p, words],
  )
  const all = useMemo(() => p.lists.flatMap((l) => l.items).flatMap((id) => words.get(id) ?? []), [p, words])
  const [pick, setPick] = useState<string | null>(null)
  const [at, setAt] = useState<number | null>(null)
  // номер прогона «всё подряд»: «стоп» и уход с экрана делают прежний недействительным
  const run = useRef(0)
  useEffect(
    () => () => {
      run.current++
      stop()
    },
    [],
  )
  useEffect(() => {
    if (at !== null)
      document.getElementById(`prep-${all[at]!.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [at, all])

  const halt = () => {
    run.current++
    stop()
    setAt(null)
  }
  const playAll = () => {
    const me = ++run.current
    const next = (k: number) => {
      if (me !== run.current) return
      if (k >= all.length) return setAt(null)
      setAt(k)
      const w = all[k]!
      const go = () => setTimeout(() => next(k + 1), PAUSE)
      say(entry(w)!.said(w, null), { onend: go, onerror: go })
    }
    next(0)
  }

  const letter = pick ? words.get(pick) : undefined
  const lv = letter && entry(letter)
  return (
    <main className="home course prep">
      <header className="topbar">
        <button className="close" aria-label="Назад" onClick={onBack}>
          ‹
        </button>
        <h1>Подготовка</h1>
      </header>
      {p.letters.length > 0 && (
        <section className="xs">
          <h2>Алфавит</h2>
          <p>Нажми на букву: её название, звук и слова курса с ней.</p>
          <div className="prep-abc">
            {grid.map((id) => {
              const l = words.get(id)!
              return (
                <button
                  key={id}
                  className={`mono ${id === pick ? 'on' : ''}`}
                  onClick={() => {
                    setPick(id === pick ? null : id)
                    if (id !== pick) say(entry(l)!.said(l, null))
                  }}
                >
                  {entry(l)!.title(l)}
                </button>
              )
            })}
          </div>
          {letter && lv && (
            <div className="prep-card">
              <section className="word">
                {lv.prompt?.(letter, undefined, 'intro', null)}
                <Say text={lv.said(letter, null)} />
              </section>
              {lv.meet?.panel(letter)}
            </div>
          )}
        </section>
      )}
      {p.lists.length > 0 && german && (
        <div className="prep-all">
          {at === null ? (
            <button className="primary" onClick={playAll}>
              ▶ Слушать всё подряд
            </button>
          ) : (
            <button className="secondary" onClick={halt}>
              ❚❚ Стоп · {at + 1} из {all.length}
            </button>
          )}
        </div>
      )}
      {p.lists.map((l) => (
        <section key={l.title} className="xs">
          <h2>{l.title}</h2>
          <ul className="prep-list">
            {l.items.map((id) => {
              const w = words.get(id)
              const v = w && entry(w)
              return w && v ? <Item key={id} w={w} v={v} data={data} on={at !== null && all[at]?.id === id} /> : null
            })}
          </ul>
        </section>
      ))}
    </main>
  )
}
