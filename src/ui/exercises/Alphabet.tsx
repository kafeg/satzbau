// Экран «Алфавита» (docs/ex-alphabet.md): своя карточка задания — буквы крупно, слово с пропуском, название на слух,
// «как читается» — слово с выделенными буквами, ответ — звук.
// Голосу — только целые слова и строчная буква (её название): заглавную он читает «Großbuchstabe B», сочетание — по буквам.
import { answerOf, givenOf } from '../../core/asked.ts'
import { NAME, SHOWN, letterOf, soundOf, sounds, alphabet as ex } from '../../core/exercises/alphabet.ts'
import { spotArticle } from '../../core/text.ts'
import type { How, Letter, Spot } from '../../core/types.ts'
import { type View, screen } from '../answer/view.ts'
import { ListenPrompt } from '../answer/Prompts.tsx'
import { SayRow } from '../answer/Say.tsx'

const spotOf = (w: Letter, q?: string) => w.words.find((s) => s.id === q)
const art = (s: Spot) => spotArticle(s)?.a ?? null
// слово записи целиком: существительное — с артиклем, и на экране, и голосом
const whole = (s: Spot) => (art(s) ? `${art(s)} ${s.de}` : s.de)
// буквы в пропуске — как в слове: в начале существительного заглавная
const cased = (s: Spot, g: string) =>
  s.at === 0 && s.de[0] !== s.de[0]!.toLowerCase() ? g[0]!.toUpperCase() + g.slice(1) : g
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

// слово записи: буквы выделены, по нажатию звучит как на экране — с артиклем
function Row({ s }: { s: Spot }) {
  const a = art(s)
  return (
    <SayRow text={whole(s)}>
      <span className="abc-tx">
        <span className="abc-w mono">
          {a && <span className={`art g-${s.g}`}>{a}</span>} {s.de.slice(0, s.at)}
          <mark>{s.de.slice(s.at, s.at + s.len)}</mark>
          {s.de.slice(s.at + s.len)}
        </span>
        <span className="abc-ru">{s.ru}</span>
      </span>
    </SayRow>
  )
}

// «как читается»: слово целиком, буквы записи выделены; звучит только после ответа
function Read({ s }: { s: Spot }) {
  const a = art(s)
  return (
    <>
      <div className="art-line" />
      <div className="abc-gapword mono">
        {a && <span className={`art g-${s.g}`}>{a}</span>} {s.de.slice(0, s.at)}
        <mark>{s.de.slice(s.at, s.at + s.len)}</mark>
        {s.de.slice(s.at + s.len)}
      </div>
      <div className="ask">как читается?</div>
    </>
  )
}

function Gap({ s, given, ok }: { s: Spot; given: string | null; ok: boolean }) {
  const a = art(s)
  return (
    <div className="abc-gapword mono">
      {a && <span className={`art g-${s.g}`}>{a}</span>} {s.de.slice(0, s.at)}
      {given === null ? (
        <span className="abc-gap" />
      ) : (
        <span className={`abc-fill ${ok ? '' : 'bad'}`}>{cased(s, given)}</span>
      )}
      {s.de.slice(s.at + s.len)}
    </div>
  )
}

// правило записи строкой: «s перед гласной ≈ з: Sohn, Seite»
const rule = (x: Letter | undefined): string | undefined =>
  x?.sound
    ? `${x.graph}${x.when ? ` ${x.when}` : ''} ≈ ${x.sound}: ${x.words.slice(0, 2).map(whole).join(', ')}`
    : undefined
// чем звучат нажатые буквы, если они тоже запись алфавита
const heard = (g: string) => rule(letterOf(g))

const view: View<string, Letter> = {
  title: (w) => w.glyph ?? w.lemma,
  options: (w, q, how?: How) =>
    how === 'word'
      ? sounds(w).map((x) => ({ a: answerOf(q ?? '', x), label: x, plain: true }))
      : q === NAME
        ? [w.glyph!, ...w.like].map((g) => ({ a: answerOf(NAME, g), label: g }))
        : [w.graph, ...w.near].map((g) => ({ a: answerOf(q ?? '', g), label: g })),
  gloss: () => null,
  art: () => null,
  ask: () => null,
  prompt: (w, q, how, given) => {
    if (how === 'intro') return <Card w={w} />
    if (how === 'word') return <Read s={spotOf(w, q)!} />
    const g = given === null ? null : givenOf(given)
    const ok = g !== null && g.toLowerCase() === w.graph
    if (q === NAME)
      return given === null ? (
        <ListenPrompt icon text={w.lemma}>
          <div className="ask">какая буква?</div>
        </ListenPrompt>
      ) : (
        <Card w={w} />
      )
    const s = spotOf(w, q)!
    // после ответа большой кнопки нет: «послушать» одна — в углу карточки
    return given === null ? (
      <ListenPrompt icon text={whole(s)}>
        <Gap s={s} given={g} ok={ok} />
        <span className="abc-hint">нажми, чтобы послушать ещё раз</span>
      </ListenPrompt>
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
        <div className="say-rows">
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
  facts: (w, got, q, how) => {
    const g = got[0] === undefined ? null : givenOf(got[0])
    const wrong = g !== null && (how === 'word' ? g !== w.sound : g.toLowerCase() !== w.graph)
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
              <div className="say-rows">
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
    const other = !wrong ? undefined : how === 'word' ? rule(soundOf(w, g)) : heard(g)
    return {
      forms: (
        <>
          {s && (
            <span className="pair">
              {art(s) && <span className={`art g-${s.g}`}>{art(s)}</span>} <span className="mono">{s.de}</span>{' '}
              <span className="sub">— {s.ru}</span>
            </span>
          )}
          <p className="abc-rule">
            <span className="abc-g">{w.graph}</span>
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
  said: (w, given, q) => {
    const s = given === null ? (w.name ? undefined : w.words[0]) : q === NAME ? undefined : spotOf(w, q)
    return s ? whole(s) : w.lemma
  },
  // в итоге урока — о чём спрашивали: «S — Es» у «какая буква?», иначе звук
  summary: (w, q) => (
    <span className="mono">
      {w.glyph ?? w.lemma}
      {q === NAME ? <span className="sub"> — {w.name}</span> : w.sound && <span className="sub"> ≈ {w.sound}</span>}
    </span>
  ),
}

export const alphabet = screen(ex, view)
