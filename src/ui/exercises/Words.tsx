// Данные упражнения «Слова» для общих частей экрана (docs/ex-words.md). Варианты — другие слова базы: переводы обычным
// шрифтом, в вопросе переводом — немецкие слова с артиклем.
import { first, others, wordOf, words as ex } from '../../core/exercises/words.ts'
import { spoken } from '../../core/text.ts'
import { ARTICLE, type How, type Lexeme, askOf } from '../../core/types.ts'
import { lemmaOf } from '../../core/verb.ts'
import { NounSg } from '../answer/NounForms.tsx'
import { type View, screen } from '../answer/view.ts'

const title = (w: Lexeme) => (w.pos === 'verb' ? lemmaOf(w) : w.lemma)
// немецкое слово целиком: «der Tisch», «die Leute», «sich freuen», «gut», «weil», «guten Tag»
const de = (w: Lexeme) =>
  w.pos === 'verb' ? lemmaOf(w) : w.pos !== 'noun' ? w.lemma : `${w.number === 'pl' ? 'die' : ARTICLE[w.gender[0]!]} ${w.lemma}`
const tone = (w: Lexeme) => (w.pos !== 'noun' ? null : w.number === 'pl' ? 'pl' : w.gender[0]!)

function Whole({ w }: { w: Lexeme }) {
  return w.pos === 'noun' && w.number === 'sg' ? <NounSg word={w} /> : <span className="mono">{de(w)}</span>
}

const view: View<string, Lexeme> = {
  title,
  options: (w, _q, how: How = 'word', mix = 0) =>
    [w, ...others(w, mix)].map((x) => (askOf(how) === 'ru' ? { a: x.id, label: de(x) } : { a: x.id, label: first(x), plain: true })),
  gloss: () => null,
  art: (w) => tone(w),
  ask: () => null,
  // письмом артикль не пишем (род — своя карточка), голосом его можно сказать
  hint: (w) => (w.pos === 'noun' ? 'напиши по-немецки, без артикля' : 'напиши по-немецки'),
  facts: (w, got) => {
    const mine = got[0]
    // нажато или написано другое слово: при ошибке — чьё это значение; слово того же значения — верно, заметки нет
    const other = mine !== undefined && mine !== w.id ? wordOf(mine) : undefined
    const was = other && first(other).toLowerCase() !== first(w).toLowerCase() ? other : undefined
    return {
      forms: (
        <span className="pair">
          <Whole w={w} /> <span className="sub">— {w.ru}</span>
        </span>
      ),
      // чьё значение нажато: «стул — это der Stuhl»
      note: was ? { text: `${first(was)} — это ${de(was)}`, kind: 'answer' } : undefined,
      rule: null,
      // у слова без форм поле примера — его часть речи (tools/lib/examples.py)
      example: w.pos === 'verb' ? 'pres:3s' : w.pos === 'noun' ? (w.number === 'pl' ? 'pl' : 'sg') : w.pos,
      mark: w.pos !== 'noun' ? 'v' : w.number === 'pl' ? 'g-pl' : `g-${w.gender[0]}`,
    }
  },
  said: (w) => (w.pos === 'noun' && w.number === 'sg' ? spoken(w, '') : de(w)),
  summary: (w) => <Whole w={w} />,
}

export const words = screen(ex, view)
