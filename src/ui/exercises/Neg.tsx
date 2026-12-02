// Экран «nicht или kein» (docs/ex-neg.md): своя карточка задания — правило клетки на знакомстве, фраза с пропуском
// одной ширины в вопросе. Перевод — только после ответа: в фразах с kein он часто говорит «нет» и выдал бы ответ.
import { ANSWERS, SHOWN, answerOf, frameOf, pickedOf } from '../../core/exercises/neg.ts'
import type { Cell, Frame } from '../../core/types.ts'
import type { View } from '../answer/view.ts'

const cut = (f: Frame) => {
  const [g, gl] = f.gap
  const [m, ml] = f.mark
  return { pre: f.de.slice(0, g), form: f.de.slice(g, g + gl), mid: f.de.slice(g + gl, m), mark: f.de.slice(m, m + ml), post: f.de.slice(m + ml) }
}
// нажатое — в пропуске, как в начале фразы: с заглавной
const cased = (f: Frame, x: string) => (f.gap[0] === 0 ? x[0]!.toUpperCase() + x.slice(1) : x)

function Rule({ w }: { w: Cell }) {
  return (
    <>
      <div className="art-line" />
      <div className="rule-big">{w.lemma}</div>
      <div className="rule-say">{w.text}</div>
      <div className="rule-pairs">
        {w.pairs.map(([a, b]) => (
          <div key={a}>
            {a}
            <span className="to">→</span>
            <b>{b}</b>
          </div>
        ))}
      </div>
    </>
  )
}

// фраза: до ответа — пропуск; после — нажатое (ошибка) или форма из фразы цветом, решающее подчёркнуто
function Phrase({ f, fill }: { f: Frame; fill: { text: string; ok: boolean } | null }) {
  const c = cut(f)
  return (
    <>
      <div className="art-line" />
      <div className="phrase">
        {c.pre}
        {/* до ответа в пропуске нет ответа даже в разметке: его прочли бы экранный диктор и копирование */}
        {fill ? <span className={`neg-fill ${fill.ok ? '' : 'bad'}`}>{fill.text}</span> : <span className="neg-gap" aria-label="пропуск" />}
        {c.mid}
        {fill ? <u>{c.mark}</u> : c.mark}
        {c.post}
      </div>
    </>
  )
}

// правило клетки строкой: {} — решающее слово фразы, *…* — жирным; у kein — какая форма стоит во фразе
function Why({ w, f }: { w: Cell; f: Frame }) {
  const c = cut(f)
  return (
    <p className="lead neg-rule">
      {w.why.split(/(\{\}|\*[^*]+\*)/).map((x, i) => (x === '{}' ? <b key={i}>{c.mark}</b> : x.startsWith('*') ? <b key={i}>{x.slice(1, -1)}</b> : x))}
      {c.form.toLowerCase() !== w.lemma && (
        <>
          , форма — как у ein: <b>{c.form.toLowerCase()}</b>
        </>
      )}
    </p>
  )
}

export const neg: View<string, Cell> = {
  title: (w) => w.lemma,
  options: (_, q) => ANSWERS.map((x) => ({ a: answerOf(q ?? '', x), label: x })),
  gloss: () => null,
  art: () => null,
  ask: () => null,
  prompt: (w, q, how, given) => {
    const f = frameOf(w, q)
    if (how === 'intro' || !f) return <Rule w={w} />
    if (given === null) return <Phrase f={f} fill={null} />
    const ok = pickedOf(given) === w.lemma
    return <Phrase f={f} fill={{ text: ok ? cut(f).form : cased(f, pickedOf(given)), ok }} />
  },
  meet: {
    tag: () => 'новое правило',
    panel: (w) => (
      <div className="neg-exs">
        {w.frames.slice(0, SHOWN).map((f) => {
          const c = cut(f)
          return (
            <div className="neg-ex" key={f.id}>
              <div className="de">
                {c.pre}
                <mark>{c.form}</mark>
                {c.mid}
                <u>{c.mark}</u>
                {c.post}
              </div>
              <div className="r">{f.tr}</div>
            </div>
          )
        })}
      </div>
    ),
  },
  facts: (w, _, q) => {
    const f = frameOf(w, q)
    return {
      forms: f && (
        <>
          <div className="hint-rule">
            <Why w={w} f={f} />
          </div>
          <p className="neg-tr">
            {f.de} — {f.tr}
          </p>
        </>
      ),
      rule: null,
      example: '',
      mark: '',
    }
  },
  // знакомство — ответ клетки; после ответа — фраза целиком
  said: (w, given, q) => (given === null ? w.lemma : (frameOf(w, q)?.de ?? w.lemma)),
  // в итоге урока — фраза с формой из неё, у знакомства без фразы — правило клетки
  summary: (w, q) => {
    const f = frameOf(w, q)
    if (!f) return <span className="mono">{w.lemma}</span>
    const c = cut(f)
    return (
      <span>
        {c.pre}
        <b className="mono">{c.form}</b>
        {c.mid}
        {c.mark}
        {c.post}
      </span>
    )
  },
}
