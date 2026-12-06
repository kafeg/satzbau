// Экран упражнения на клетки правила (docs/app.md, «Карточка и элемент»): своя карточка задания — правило клетки на
// знакомстве, фраза с пропуском одной ширины в вопросе. Перевод — только после ответа: он часто выдаёт ответ («нет» у
// kein, роль слова у падежа). Так выглядят «nicht или kein», «Nominativ или Akkusativ», окончания прилагательных и
// «ein, mein, dieser»; кнопки — у упражнения или у фразы.
import { answerOf, givenOf } from '../../core/asked.ts'
import { SHOWN, frameOf, rightOf } from '../../core/cell.ts'
import type { Cell, Frame } from '../../core/types.ts'
import type { View } from './view.ts'

// куски фразы: пропуск и решающее (оно бывает и после пропуска — «nicht meine Größe», и вокруг него — «ohne mich»)
type Piece = { text: string; gap: boolean; mark: boolean }
function pieces(f: Frame): Piece[] {
  const [g, gl] = f.gap
  const [m, ml] = f.mark
  const at = [...new Set([0, g, g + gl, m, m + ml, f.de.length])].sort((a, b) => a - b)
  return at.slice(1).flatMap((b, k) => {
    const a = at[k]!
    return a < b ? [{ text: f.de.slice(a, b), gap: a >= g && b <= g + gl, mark: a >= m && b <= m + ml }] : []
  })
}
const formOf = (f: Frame) => f.de.slice(f.gap[0], f.gap[0] + f.gap[1])
const markOf = (f: Frame) => f.de.slice(f.mark[0], f.mark[0] + f.mark[1])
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

// фраза: до ответа — пропуск; после — нажатое (ошибка) или форма из фразы цветом, решающее подчёркнуто. Знак сразу за
// пропуском — с ним в одной строке: иначе точка уезжает на новую строку одна
function Phrase({ f, fill }: { f: Frame; fill: { text: string; ok: boolean } | null }) {
  const ps = pieces(f)
  const PUNCT = /^[.,!?;:…»“"]+/
  // основа перед пропуском внутри слова (tief___) и знак за пропуском — с ним в одной строке
  const stem = (k: number) => (ps[k + 1]?.gap ? (/\p{L}+$/u.exec(ps[k]!.text)?.[0] ?? '') : '')
  const plain = (k: number, text: string) => (ps[k]!.mark && fill ? <Under key={k} text={text} /> : text)
  return (
    <>
      <div className="art-line" />
      <div className="phrase">
        {ps.map((p, k) => {
          if (p.gap) {
            const before = k > 0 ? stem(k - 1) : ''
            const glue = PUNCT.exec(ps[k + 1]?.text ?? '')?.[0] ?? ''
            return (
              <span key={k} className={`cell-at ${before ? 'inner' : ''}`}>
                {before && plain(k - 1, before)}
                {/* до ответа в пропуске нет ответа даже в разметке: его прочли бы экранный диктор и копирование */}
                {fill ? <span className={`cell-fill ${fill.ok ? '' : 'bad'}`}>{fill.text}</span> : <span className="cell-gap" aria-label="пропуск" />}
                {glue}
              </span>
            )
          }
          const head = k > 0 && ps[k - 1]!.gap ? p.text.slice((PUNCT.exec(p.text)?.[0] ?? '').length) : p.text
          return plain(k, head.slice(0, head.length - stem(k).length))
        })}
      </div>
    </>
  )
}

// подчёркнуто без пробелов по краям: «für » перед пропуском — «für» и пробел
function Under({ text }: { text: string }) {
  const [, a, b, c] = /^(\s*)(.*?)(\s*)$/s.exec(text)!
  return (
    <>
      {a}
      {b && <u>{b}</u>}
      {c}
    </>
  )
}

// правило клетки строкой: {} — решающее во фразе, *…* — жирным; form — какая форма стоит во фразе (у kein: keinen)
function Why({ w, f, form }: { w: Cell; f: Frame; form: boolean }) {
  const g = formOf(f).toLowerCase()
  return (
    <p className="lead cell-rule">
      {(w.why[f.why] ?? w.why[0]!).split(/(\{\}|\*[^*]+\*)/).map((x, i) => (x === '{}' ? <b key={i}>{markOf(f)}</b> : x.startsWith('*') ? <b key={i}>{x.slice(1, -1)}</b> : x))}
      {form && g !== w.answer && (
        <>
          , форма — как у ein: <b>{g}</b>
        </>
      )}
    </p>
  )
}

// buttons — кнопки фразы по порядку (нет — кнопки самой фразы, Frame.buttons: der, den; mein, meine), label — как их
// подписать (окончание — «-en»); form — показывать в разборе форму из фразы, если она не ответ клетки
type Opts = { buttons?: (w: Cell, f: Frame | undefined) => readonly string[]; label?: (x: string) => string; form?: boolean }
export function cellView({ buttons = (_, f) => f?.buttons ?? [], label = (x) => x, form = false }: Opts = {}): View<string, Cell> {
  return {
    title: (w) => w.lemma,
    options: (w, q) => buttons(w, frameOf(w, q)).map((x) => ({ a: answerOf(q ?? '', x), label: label(x) })),
    gloss: () => null,
    art: () => null,
    ask: () => null,
    prompt: (w, q, how, given) => {
      const f = frameOf(w, q)
      if (how === 'intro' || !f) return <Rule w={w} />
      if (given === null) return <Phrase f={f} fill={null} />
      const ok = givenOf(given).toLowerCase() === rightOf(w, q)
      return <Phrase f={f} fill={{ text: ok ? formOf(f) : cased(f, givenOf(given)), ok }} />
    },
    meet: {
      tag: () => 'новое правило',
      panel: (w) => (
        <div className="cell-exs">
          {w.frames.slice(0, SHOWN).map((f) => (
            <div className="cell-ex" key={f.id}>
              <div className="de">
                {pieces(f).map((p, k, ps) =>
                  p.gap ? (
                    // окончание — вплотную к основе
                    <mark key={k} className={k > 0 && /\p{L}$/u.test(ps[k - 1]!.text) ? 'inner' : undefined}>
                      {p.text}
                    </mark>
                  ) : p.mark ? (
                    <Under key={k} text={p.text} />
                  ) : (
                    p.text
                  ),
                )}
              </div>
              <div className="r">{f.tr}</div>
            </div>
          ))}
        </div>
      ),
    },
    facts: (w, _, q) => {
      const f = frameOf(w, q)
      return {
        forms: f && (
          <>
            <div className="hint-rule">
              <Why w={w} f={f} form={form} />
            </div>
            <p className="cell-tr">
              {f.de} — {f.tr}
            </p>
          </>
        ),
        rule: null,
        example: '',
        mark: '',
      }
    },
    // знакомство — название клетки; после ответа — фраза целиком
    said: (w, given, q) => (given === null ? w.lemma : (frameOf(w, q)?.de ?? w.lemma)),
    // в итоге урока — фраза с формой из неё; у знакомства без фразы — название клетки и её пример (у двух клеток
    // бывает одно название: nicht)
    summary: (w, q) => {
      const f = frameOf(w, q)
      if (!f)
        return (
          <span>
            <span className="mono">{w.lemma}</span>
            {w.pairs[0] && <span className="sub"> ({w.pairs[0][1]})</span>}
          </span>
        )
      return (
        <span>
          {pieces(f).map((p, k) =>
            p.gap ? (
              <b key={k} className="mono">
                {p.text}
              </b>
            ) : (
              p.text
            ),
          )}
        </span>
      )
    },
  }
}
