// Экран «Чисел» (docs/ex-num.md): своя карточка задания — цифры крупно или число на слух; знакомство — правило ступени
// и её числа строками, по нажатию звучат.
import { answerOf, givenOf } from '../../core/asked.ts'
import { near, valueOf, wordOf, num as ex } from '../../core/exercises/num.ts'
import { type Num, askOf } from '../../core/types.ts'
import { ListenPrompt } from '../answer/Prompts.tsx'
import { SayRow } from '../answer/Say.tsx'
import { type View, screen } from '../answer/view.ts'
import { WordPrompt } from '../answer/WordPrompt.tsx'

// число и его слово строкой: по нажатию звучит
function Row({ n }: { n: number }) {
  return (
    <SayRow text={wordOf(n)}>
      <span className="num-n mono">{n}</span>
      <span className="num-w mono">{wordOf(n)}</span>
    </SayRow>
  )
}

// что значит нажатое или написанное, если это другое число: «74 — vierundsiebzig», «sechzig — это 60»
function other(q: number, g: string): string | undefined {
  const v = valueOf(g)
  if (v === undefined || v === q) return undefined
  return /^\d+$/.test(g) ? `${v} — ${wordOf(v)}` : `${g} — это ${v}`
}

const view: View<string, Num> = {
  title: (w) => w.lemma,
  options: (_w, q, how) => {
    const n = Number(q)
    // на слух — цифры, иначе слова
    const label = (x: number) => (how && askOf(how) === 'listen' ? String(x) : wordOf(x))
    return [n, ...near(n)].map((x) => ({ a: answerOf(q ?? '', label(x)), label: label(x) }))
  },
  gloss: () => null,
  art: () => null,
  ask: () => null,
  hint: () => 'напиши словом, слитно',
  prompt: (w, q, how, given) => {
    if (how === 'intro') return <WordPrompt lemma={w.lemma} ru={w.text} art={null} ask={null} />
    if (askOf(how) === 'listen' && given === null) return <ListenPrompt text={wordOf(Number(q))} />
    return <WordPrompt lemma={q ?? ''} ru={null} art={null} ask={null} />
  },
  meet: {
    tag: () => 'новые числа',
    panel: (w) => (
      <div className={`say-rows ${w.shown.length > 9 ? 'three' : w.shown.length > 6 ? 'two' : ''}`}>
        {w.shown.map((n) => (
          <Row key={n} n={n} />
        ))}
      </div>
    ),
  },
  facts: (w, got, q) => {
    const n = Number(q)
    const x = got[0] === undefined ? undefined : other(n, givenOf(got[0]))
    return {
      forms: (
        <>
          <span className="pair">
            <span className="mono">{n}</span> <span className="sub">—</span> <span className="mono">{wordOf(n)}</span>
          </span>
          <p className="num-text">{w.text}</p>
        </>
      ),
      note: x ? { text: x, kind: 'answer' } : undefined,
      rule: null,
      example: '',
      mark: '',
    }
  },
  // знакомство (ответа нет) — числа знакомства; после ответа — спрошенное число
  said: (w, given, q) => (given === null || q === undefined ? w.shown.map(wordOf).join(', ') : wordOf(Number(q))),
  summary: (w, q) =>
    q === undefined ? (
      <span className="mono">{w.lemma}</span>
    ) : (
      <span className="mono">
        {q} <span className="sub">— {wordOf(Number(q))}</span>
      </span>
    ),
}

export const num = screen(ex, view)
