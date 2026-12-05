// Карточка слова в разборе: формы → карточка объяснения (простыми словами, метка класса, потом правило; ещё правила —
// Facts.more) → пример;
// у упражнения с Facts.last формы — последними. Одинаково при верном и неверном ответе; пример не показываем, если
// фраза уже на экране.
import type { Cloze, How, Word } from '../../core/types.ts'
import type { Data } from '../../store/db.ts'
import type { View } from './view.ts'
import { Example } from './Example.tsx'
import { Rule } from './Rule.tsx'

// field — поле подсказки карточки (lesson.fieldOf: «gender», «pres:2s»); got и q — ответы и вопрос разбора
// (lesson.results); how — подача шага; phrase — фраза задания на экране (подача «во фразе»)
type Props = { view: View<unknown, Word>; field: string; word: Word; got: unknown[]; q?: string; how: How; data: Data; phrase: Cloze | null }

export function WordFacts({ view, field, word, got, q, how, data, phrase }: Props) {
  const f = view.facts(word, got, q, how, phrase)
  const hint = f.rule ? data.hint(word.id, field) : null
  // правила одной карточкой: основное по полю карточки, под ним ещё (Facts.more), если у слова есть подсказка
  const rules = [
    ...(hint && f.rule ? [{ hint, view: f.rule }] : []),
    ...(f.more ?? []).flatMap((m) => {
      const h = data.hint(word.id, m.field)
      return h ? [{ hint: h, view: m.rule }] : []
    }),
  ]
  // одно объяснение — одна карточка: сначала простыми словами, под ним метка и правило
  const lead = f.note?.text ?? null
  const forms = <div className={`full forms ${f.last ? 'last' : ''}`}>{f.forms}</div>
  return (
    <div className="wf">
      {!f.last && forms}
      {rules.length > 0 ? (
        <Rule rules={rules} lead={lead} label={f.label} />
      ) : (
        (lead || f.label) && (
          <div className="hint-rule">
            {lead && <p className="lead">{lead}</p>}
            {f.label && <p className="kind">{f.label}</p>}
          </div>
        )
      )}
      {!phrase && <Example data={data} wordId={word.id} field={f.example} mark={f.mark} />}
      {f.last && forms}
    </div>
  )
}
