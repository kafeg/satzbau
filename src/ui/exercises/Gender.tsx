// Данные упражнения «Род» для общих частей экрана (docs/ex-gender.md). Цвет рода — у метки над словом и в
// разборе; кнопки цветом рода не красим: красный die читался бы как «неверно».
import { ORDER, right, gender as ex } from '../../core/exercises/gender.ts'
import { spoken } from '../../core/text.ts'
import { ARTICLE, type Gender as G, type Noun } from '../../core/types.ts'
import { Art } from '../answer/Art.tsx'
import { NounForms, NounSg } from '../answer/NounForms.tsx'
import { type View, screen } from '../answer/view.ts'

// над словом и в пропуске фразы: выбранный, если он тоже верен (у слова с двумя родами), иначе верный
const art = (w: Noun, given: G | null) => (given === null ? null : right(w, given) ? given : w.gender[0]!)

const view: View<G, Noun> = {
  title: (w) => w.lemma,
  // tone — артикль в строке раскладки цветом рода
  options: () => ORDER.map((g) => ({ a: g, label: ARTICLE[g], tone: `art g-${g}` })),
  art,
  ask: () => null,
  phrase: { fill: (w, given) => art(w, given)!, cue: () => null },
  board: { title: 'Разложи по артиклям', tag: (n) => `${n} слов`, place: 'before', row: (w) => w.lemma, sub: (w) => w.ru, said: (w) => `${ARTICLE[w.gender[0]!]} ${w.lemma}` },
  facts: (w) => {
    const [g, ...also] = w.gender
    return {
      forms: <NounForms word={w} also={also.map((x) => ARTICLE[x]).join(', ')} />,
      example: 'sg',
      mark: `g-${g}`,
      rule: {
        own: <Art g={g!} />,
        part: (head) => (
          <>
            <span className="pre">как последняя часть</span>
            <span>
              <Art g={g!} /> {head}
            </span>
          </>
        ),
        why: 'сложное слово берёт род последней части',
      },
    }
  },
  said: (w) => spoken(w),
  summary: (w) => <NounSg word={w} />,
}

export const gender = screen(ex, view)
