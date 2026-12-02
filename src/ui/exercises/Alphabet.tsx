// Экран «Алфавита» (docs/ex-alphabet.md): своя карточка задания — буквы крупно, слово с пропуском, название на слух.
// Голосу — только целые слова и строчная буква (её название): заглавную он читает «Großbuchstabe B», сочетание — по буквам.
import { useEffect } from 'react'
import { NAME, SHOWN, answerOf, glyphOf, letterOf } from '../../core/exercises/alphabet.ts'
import { ARTICLE, type Letter, type Spot } from '../../core/types.ts'
import type { View } from '../answer/view.ts'
import { say, stop } from '../speech.ts'

const SPEAKER = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M4 9v6h4l5 4V5L8 9z" />
    <path d="M16 9a4 4 0 0 1 0 6" />
    <path d="M18.5 6.5a8 8 0 0 1 0 11" />
  </svg>
)

const spotOf = (w: Letter, q?: string) => w.words.find((s) => s.id === q)
const art = (s: Spot) => (s.g === null ? null : s.g === 'pl' ? 'die' : ARTICLE[s.g])
// буквы в пропуске — как в слове: в начале существительного заглавная
const cased = (s: Spot, g: string) => (s.at === 0 && s.de[0] !== s.de[0]!.toLowerCase() ? g[0]!.toUpperCase() + g.slice(1) : g)
const pct = (w: Letter) => `${(Math.floor((1000 * w.ok) / w.total) / 10).toLocaleString('ru')} %`

function Glyph({ w }: { w: Letter }) {
  const big = w.glyph ?? w.lemma
  return (
    <div className="abc-glyph mono">
      {big}
      {big !== w.lemma && <span className="abc-lo">{w.lemma}</span>}
    </div>
  )
}

// название буквы; звучит — угловой «послушать» карточки (View.said: строчная буква, голос говорит её название)
function Name({ w }: { w: Letter }) {
  return (
    <div className="abc-name">
      называется <b>{w.name}</b>
      <span className="abc-ipa">[{w.nameIpa}]</span>
    </div>
  )
}

function Sound({ w }: { w: Letter }) {
  return (
    <div className="abc-sound">
      <b>≈ {w.sound}</b>
      <span className="abc-ipa">{w.ipa}</span>
      {w.when && <span className="abc-when">{w.when}</span>}
    </div>
  )
}

function Card({ w }: { w: Letter }) {
  return (
    <>
      <div className="art-line" />
      <Glyph w={w} />
      {w.name && <Name w={w} />}
      {w.sound && <Sound w={w} />}
    </>
  )
}

// слово записи: буквы выделены, по нажатию звучит
function Row({ s }: { s: Spot }) {
  const a = art(s)
  return (
    <button className="abc-row" onClick={(e) => (e.currentTarget.blur(), say(s.de))}>
      <span className="abc-tx">
        <span className="abc-w mono">
          {a && <span className={`art g-${s.g}`}>{a}</span>} {s.de.slice(0, s.at)}
          <mark>{s.de.slice(s.at, s.at + s.len)}</mark>
          {s.de.slice(s.at + s.len)}
        </span>
        <span className="abc-ru">{s.ru}</span>
      </span>
      {SPEAKER}
    </button>
  )
}

// вопрос на слух: звучит сам при показе, кнопка — ещё раз
function Listen({ text, children }: { text: string; children: React.ReactNode }) {
  useEffect(() => {
    say(text)
    return () => void stop()
  }, [text])
  return (
    <>
      <div className="art-line" />
      <button className="abc-say" aria-label="послушать ещё раз" onClick={(e) => (e.currentTarget.blur(), say(text))}>
        {SPEAKER}
      </button>
      {children}
    </>
  )
}

function Gap({ s, given, ok }: { s: Spot; given: string | null; ok: boolean }) {
  return (
    <div className="abc-gapword mono">
      {s.de.slice(0, s.at)}
      {given === null ? <span className="abc-gap" /> : <span className={`abc-fill ${ok ? '' : 'bad'}`}>{cased(s, given)}</span>}
      {s.de.slice(s.at + s.len)}
    </div>
  )
}

// чем звучат нажатые буквы, если они тоже запись алфавита: «s перед гласной ≈ з: Sohn, Seite»
function heard(g: string): string | undefined {
  const x = letterOf(g)
  if (!x?.sound) return undefined
  return `${g}${x.when ? ` ${x.when}` : ''} ≈ ${x.sound}: ${x.words.slice(0, 2).map((s) => s.de).join(', ')}`
}

export const alphabet: View<string, Letter> = {
  title: (w) => w.glyph ?? w.lemma,
  options: (w, q) =>
    q === NAME
      ? [w.glyph!, ...w.like].map((g) => ({ a: answerOf(NAME, g), label: g }))
      : [w.lemma, ...w.near].map((g) => ({ a: answerOf(q ?? '', g), label: g })),
  gloss: () => null,
  art: () => null,
  ask: () => null,
  prompt: (w, q, how, given) => {
    if (how === 'intro') return <Card w={w} />
    const g = given === null ? null : glyphOf(given)
    const ok = g !== null && g.toLowerCase() === w.lemma
    if (q === NAME)
      return given === null ? (
        <Listen text={w.lemma}>
          <div className="ask">какая буква?</div>
        </Listen>
      ) : (
        <Card w={w} />
      )
    const s = spotOf(w, q)!
    // после ответа большой кнопки нет: «послушать» одна — в углу карточки
    return given === null ? (
      <Listen text={s.de}>
        <Gap s={s} given={g} ok={ok} />
        <span className="abc-hint">нажми, чтобы послушать ещё раз</span>
      </Listen>
    ) : (
      <>
        <div className="art-line" />
        <Gap s={s} given={g} ok={ok} />
      </>
    )
  },
  meet: {
    tag: (w) => (w.glyph ? 'новая буква' : 'новое сочетание'),
    panel: (w) =>
      w.words.length > 0 ? (
        <div className="abc-words">
          {w.words.slice(0, SHOWN).map((s) => (
            <Row key={s.id} s={s} />
          ))}
        </div>
      ) : (
        <div className="hint-rule">
          <p className="lead">Одного звука у буквы нет — учим название: им диктуют слово по буквам.</p>
        </div>
      ),
  },
  facts: (w, got, q) => {
    const g = got[0] === undefined ? null : glyphOf(got[0])
    const wrong = g !== null && g.toLowerCase() !== w.lemma
    if (q === NAME) {
      const x = wrong ? letterOf(g.toLowerCase()) : undefined
      return {
        // буква, название и слово с ней (у буквы без звука — без слова)
        forms: (
          <>
            <span className="pair">
              <span className="mono">{w.glyph}</span> <span className="sub">— {w.name}</span>
            </span>
            {w.words[0] && (
              <div className="abc-words">
                <Row s={w.words[0]} />
              </div>
            )}
          </>
        ),
        note: x?.name ? { text: `${x.glyph} — это ${x.name}`, kind: 'answer' } : undefined,
        rule: null,
        example: '',
        mark: '',
      }
    }
    const s = spotOf(w, q)
    const other = wrong ? heard(g) : undefined
    return {
      forms: (
        <>
          {s && (
            <span className="pair">
              {art(s) && <span className={`art g-${s.g}`}>{art(s)}</span>} <span className="mono">{s.de}</span> <span className="sub">— {s.ru}</span>
            </span>
          )}
          <p className="abc-rule">
            <span className="abc-g">{w.lemma}</span>
            {w.when ? ` ${w.when}` : ''} ≈ {w.sound} {w.ipa} — в {pct(w)} слов курса
          </p>
        </>
      ),
      note: other ? { text: other, kind: 'answer' } : undefined,
      rule: null,
      example: '',
      mark: '',
    }
  },
  // знакомство (ответа нет) — название буквы, у сочетания — первое слово; после ответа — то, о чём спрашивали
  said: (w, given, q) =>
    given === null ? (w.name ? w.lemma : (w.words[0]?.de ?? w.lemma)) : q === NAME ? w.lemma : (spotOf(w, q)?.de ?? w.lemma),
  // в итоге урока — о чём спрашивали: «S — Es» у «какая буква?», иначе звук
  summary: (w, q) => (
    <span className="mono">
      {w.glyph ?? w.lemma}
      {q === NAME ? <span className="sub"> — {w.name}</span> : w.sound && <span className="sub"> ≈ {w.sound}</span>}
    </span>
  ),
}
