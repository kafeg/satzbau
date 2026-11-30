// Данные упражнения «Множественное число» для общих частей экрана (docs/ex-plural.md). Варианты — типы формы,
// не слова: неправильные формы на экран не выводятся никогда.
import { LABEL, type Parse, type Pl, parse, right, typeLabel, typesFor } from '../../core/exercises/plural.ts'
import { spoken } from '../../core/text.ts'
import { ARTICLE, type How, type Noun } from '../../core/types.ts'
import { NounForms } from '../answer/NounForms.tsx'
import type { Note, View } from '../answer/view.ts'

// тип на кнопке: знак умлаута крупнее и цветом — мелкие две точки над чёрточкой читались как прочерк
function Type({ p }: { p: Pl }) {
  const t = typeLabel(p)
  return t.startsWith('¨') ? (
    <>
      <span className="uml">¨</span>
      {t.slice(1)}
    </>
  ) : (
    <>{t}</>
  )
}

// форма, по которой показываем разбор: та, что совпала с ответом (письмом — сама написанная), иначе первая;
// у формы вне типов (Museen) разбора нет — null
function shown(w: Noun, a: Pl | null): [string, Parse | null] {
  const forms = w.plural.map((f): [string, Parse | null] => [f, parse(w.lemma, f)])
  const hit = a && forms.find(([f, p]) => (a.form !== undefined ? f === a.form : p !== null && p.end === a.end && p.uml === a.uml))
  return hit ?? forms[0]!
}

// форма в разборе: при верном ответе — совпавшая с ним, иначе первая; null — множественного нет
function form(w: Noun, given: Pl | null, how: How): [string, Parse | null] | null {
  return w.plural.length === 0 ? null : shown(w, given !== null && right(w, given, how) ? given : null)
}

// форма с выделенными изменёнными буквами: умлаут и окончание
function Form({ form, p }: { form: string; p: Parse }) {
  const cut = form.length - p.tail
  return (
    <span className="mono">
      {[...form.slice(0, cut)].map((ch, i) => (i === p.at ? <b key={i}>{ch}</b> : ch))}
      {p.tail > 0 && <b>{form.slice(cut)}</b>}
    </span>
  )
}

// как образована форма: «без окончания, форма не меняется», «окончание -e и умлаут u → ü»
function how(lemma: string, p: Parse): string {
  const uml = p.uml ? `умлаут ${lemma[p.at]} → ${'äöüÄÖÜ'['aouAOU'.indexOf(lemma[p.at]!)]}` : ''
  if (p.end === '') return uml ? `без окончания, только ${uml}` : 'без окончания, форма не меняется'
  return `окончание ${LABEL[p.end]}${uml ? ` и ${uml}` : ''}`
}

// при ошибке — как образована верная форма (верная кнопка отмечена «верно»); если окончание угадано — чего не хватило
function note(w: Noun, a: Pl, p: Parse): Note {
  if (a.end === null) return { text: a.form !== undefined ? how(w.lemma, p) : `множественное есть: ${how(w.lemma, p)}`, kind: 'form' }
  if (p.end !== a.end) return { text: how(w.lemma, p), kind: 'form' }
  return { text: p.uml ? 'окончание угадал, не хватило умлаута' : 'окончание угадал, умлаут здесь не нужен', kind: 'answer' }
}

export const plural: View<Pl, Noun> = {
  title: (w) => w.lemma,
  // типы и «kein Pl.» последней — обычной кнопкой: столбцы по общему правилу (Choices.layout)
  options: (w) => typesFor(w.lemma).map((t) => ({ a: t, label: typeLabel(t), show: <Type p={t} /> })),
  art: (w) => w.gender[0]!,
  ask: () => 'die …?',
  // в пропуске — форма из фразы цветом множественного; под фразой — какое слово и что нужно мн. ч.: перевод бывает
  // в ед. ч. («революционное время»), а письмом и голосом типов на кнопках не видно
  phrase: { fill: () => 'pl', cue: (w) => `${ARTICLE[w.gender[0]!]} ${w.lemma}, мн. ч.` },
  facts: (w, got, _q, h) => {
    const given = got[0] ?? null
    const ok = given !== null && right(w, given, h)
    const pl = form(w, given, h)
    if (!pl)
      return {
        forms: <NounForms word={w} />,
        note: given && !ok ? { text: 'множественного у этого слова нет', kind: 'form' } : undefined,
        example: 'sg',
        mark: `g-${w.gender[0]}`,
        rule: null,
      }
    const [f, p] = pl
    const also = w.plural.filter((x) => x !== f).join(', ')
    // форма вне восьми типов (Museen): формы и пример, без объяснения типа и правила
    if (!p) return { forms: <NounForms word={w} pl={<span className="mono">{f}</span>} also={also} />, example: 'pl', mark: 'g-pl', rule: null }
    return {
      forms: <NounForms word={w} pl={<Form form={f} p={p} />} also={also} />,
      note: given && !ok ? note(w, given, p) : undefined,
      example: 'pl',
      mark: 'g-pl',
      // правило судит о первой форме слова: при другой показанной форме («также») оно бы ей противоречило
      rule: f !== w.plural[0] ? null : {
        // «а здесь …» у исключения — словами: одинокий знак умлаута читается плохо
        own: how(w.lemma, p),
        part: (head) => (
          <>
            <span className="pre">как у последней части</span>
            <span>{head}</span>
          </>
        ),
        why: 'сложное слово берёт множественное последней части',
      },
    }
  },
  // озвучка — после ответа любой подачей; во фразе звучит сама фраза (Lesson), здесь — основная
  said: (w, given) => spoken(w, form(w, given, 'word')?.[0]),
  summary: (w) => <NounForms word={w} />,
}
