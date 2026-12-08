// Данные упражнения «Готовые фразы» для общих частей экрана (docs/ex-phrasebook.md). Варианты — другие фразы курса:
// переводы обычным шрифтом, в вопросе переводом — немецкие фразы.
import { others, phraseOf, phrasebook as ex } from '../../core/exercises/phrasebook.ts'
import { type How, type Phrase, askOf } from '../../core/types.ts'
import { type View, screen } from '../answer/view.ts'

const view: View<string, Phrase> = {
  title: (w) => w.lemma,
  options: (w, _q, how: How = 'word', mix = 0) =>
    [w, ...others(w, mix)].map((x) =>
      askOf(how) === 'ru' ? { a: x.id, label: x.lemma } : { a: x.id, label: x.ru, plain: true },
    ),
  gloss: () => null,
  art: () => null,
  ask: () => null,
  facts: (w, got) => {
    // нажата или написана другая фраза курса: чей это перевод
    const other = got[0] !== undefined && got[0] !== w.id ? phraseOf(got[0]) : undefined
    return {
      forms: (
        <span className="pair">
          <span className="mono">{w.lemma}</span> <span className="sub">— {w.ru}</span>
        </span>
      ),
      note: other && other.ru !== w.ru ? { text: `${other.ru} — это ${other.lemma}`, kind: 'answer' } : undefined,
      rule: null,
      // пример фразе не нужен: она сама пример
      example: 'phrase',
      mark: 'v',
    }
  },
  said: (w) => w.lemma,
  // знакомство: метка; панели нет — примера у фразы нет (Example пуст)
  meet: { panel: () => null, tag: () => 'новая фраза' },
  summary: (w) => <span className="mono">{w.lemma}</span>,
}

export const phrasebook = screen(ex, view)
