// Раздел объяснения (docs/course.md, «Раздел»): наш текст, таблица из данных или текста раздела, примечание, источники.
// hit — элемент, из ответа на который пришли: его строка выделена.
import type { Section as S } from '../../core/course.ts'
import { percent } from '../../core/rules.ts'
import { article, spotArticle } from '../../core/text.ts'
import { isLexeme, type Letter, type Word } from '../../core/types.ts'
import { say, useGerman } from '../speech.ts'

export function Mark({ de, at, len }: { de: string; at: number; len: number }) {
  return (
    <>
      {de.slice(0, at)}
      <b>{de.slice(at, at + len)}</b>
      {de.slice(at + len)}
    </>
  )
}

// существительное — с артиклем в цвет рода, и на экране, и голосом
function Art({ a, g }: { a: string; g: string }) {
  return <span className={`art g-${g}`}>{a}</span>
}

// пример правила: слово курса, IPA Викисловаря и перевод; с голосом — нажать и послушать
function Example({ lemma, w, voice }: { lemma: string; w?: Word; voice: boolean }) {
  const ipa = w && isLexeme(w) ? w.ipa : null
  const a = w ? article(w) : null
  const text = (
    <>
      {a && <Art {...a} />} {lemma}
    </>
  )
  return (
    <div className="exw">
      {voice ? <button onClick={() => say(a ? `${a.a} ${lemma}` : lemma)}>{text}</button> : text}
      {ipa && <span className="ipa"> {ipa}</span>}
      {w?.ru && <span className="ru"> — {w.ru}</span>}
    </div>
  )
}

function Table({ s, words, hit }: { s: S; words: Map<string, Word>; hit?: string }) {
  const voice = useGerman()
  const t = s.table
  if (!t) return null
  if (t.kind === 'letters')
    return (
      <table className="lt">
        <tbody>
          {t.ids.map((id) => {
            const l = words.get(id) as Letter
            const w = l.words[0]
            return (
              <tr key={id} className={id === hit ? 'hit' : ''}>
                <td className="g">{l.lemma}</td>
                <td className="nm">
                  {l.name} {l.nameIpa && `[${l.nameIpa}]`}
                </td>
                <td className="snd">{l.sound && `≈ ${l.sound}`}</td>
                <td className="w">
                  {w && spotArticle(w) && <Art {...spotArticle(w)!} />} {w && <Mark de={w.de} at={w.at} len={w.len} />}
                </td>
                <td className="p">{l.total > 0 && percent(l.ok / l.total)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  if (t.kind === 'gloss')
    return (
      <table className="lt gt">
        <tbody>
          {t.rows.map(([id, tag]) => {
            const w = words.get(id!)!
            return (
              <tr key={id} className={id === hit ? 'hit' : ''}>
                <td className="w">
                  {article(w) && <Art {...article(w)!} />} {w.lemma}
                </td>
                <td className="ru">{w.ru}</td>
                <td className="when">{tag}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  if (t.kind === 'rules') {
    const byLemma = new Map([...words.values()].filter(isLexeme).map((w) => [w.lemma, w]))
    return (
      <table className="lt rt">
        <tbody>
          {t.rows.map(([rule, ...xs]) => (
            <tr key={rule}>
              <td className="rule">{rule}</td>
              <td className="w">
                {xs.map((x) => (
                  <Example key={x} lemma={x} w={byLemma.get(x)} voice={voice} />
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  return (
    <table className="lt gt">
      <tbody>
        {t.rows.map(([de, ru, tag]) => (
          <tr key={de}>
            <td className="w">{de}</td>
            <td className="ru">{ru}</td>
            <td className="when">{tag}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Section({ s, n, words, hit }: { s: S; n: number; words: Map<string, Word>; hit?: string }) {
  return (
    <section className={`xs ${hit ? 'hl' : ''}`}>
      <h2>
        {n} · {s.title}
      </h2>
      <p>{s.text}</p>
      <Table s={s} words={words} hit={hit} />
      {s.note && <p className="note">{s.note}</p>}
      <div className="refs">
        {s.table?.kind === 'letters' && <span>доля — в словах курса по IPA Викисловаря · </span>}
        {s.refs.map((r, i) => (
          <span key={r.url}>
            {i > 0 && ' · '}
            <a href={r.url} target="_blank" rel="noreferrer">
              {r.label} ↗
            </a>
          </span>
        ))}
      </div>
    </section>
  )
}
