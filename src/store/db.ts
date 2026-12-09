// Единственный модуль, который читает базу (docs/data-model.md, «База приложения»).
// База только читается: sql.js держит её в памяти, офлайн — в кэше поставленной версии (store/offline.ts).
import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import type { Module, Scene, Section } from '../core/course.ts'
import type { Cell, Cloze, Example, Frame, Hint, Letter, Level, Noun, Num, Phrase, Spot, Theme, Verb, Word } from '../core/types.ts'
import { cached } from './offline.ts'

export type Data = {
  meta: Record<string, string>
  // слова курса всех частей речи (таблица words), буквы алфавита (letters), клетки правила (cells), ступени чисел (numbers)
  // и готовые фразы (phrases); кому какое
  // упражнение подходит — решает fits
  words: Word[]
  // существительные из words — экранам, которые пока знают только их
  nouns: Noun[]
  // темы по порядку, слова темы — в порядке показа
  themes: Theme[]
  // модули курса по порядку (docs/course.md)
  modules: Module[]
  // пример в разборе по полю (tools/lib/examples.py, выбран при сборке): sg — слово в ед. ч. (к роду: с артиклем рода
  // перед словом, если есть такая фраза), pl — во мн. ч., pres:2s — Präsens этим лицом; у отделяемого — и приставка
  example(wordId: string, field: string): Example | null
  // фраза для подачи «во фразе» по полю слова (tools/lib/clozes.py) или null
  cloze(wordId: string, field: string): Cloze | null
  // подсказка правила по полю слова (Exercise.field: 'gender', 'plural'): самое надёжное подходящее правило или исключение
  hint(wordId: string, field: string): Hint | null
}

// сколько скачано: total — размер файла от сервера; null — размер неизвестен или сервер снял gzip сам (Content-Encoding:
// тогда Content-Length — сжатые байты, а поток отдаёт распакованные, и проценты врали бы)
export type Progress = (got: number, total: number | null) => void

export async function bytes(url: string, progress?: Progress, have?: Response): Promise<Uint8Array> {
  const res = have ?? (await fetch(url))
  if (!res.ok) throw new Error(`база: ${res.status} ${url}`)
  const size = Number(res.headers.get('Content-Length'))
  const total = size > 0 && !res.headers.get('Content-Encoding') ? size : null
  const parts: Uint8Array[] = []
  let got = 0
  const reader = res.body!.getReader()
  progress?.(0, total)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    progress?.(got, total)
  }
  const buf = new Uint8Array(got)
  let at = 0
  for (const p of parts) {
    buf.set(p, at)
    at += p.length
  }
  // сервер мог уже снять gzip сам (Content-Encoding): тогда магических байтов нет
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf
  const out = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(out).arrayBuffer())
}

function rows(db: Database, sql: string, params: SqlValue[] = []): Record<string, SqlValue>[] {
  const st = db.prepare(sql, params)
  const out: Record<string, SqlValue>[] = []
  while (st.step()) out.push(st.getAsObject())
  st.free()
  return out
}

export function open(db: Database): Data {
  // сколько таких же токенов во фразе раньше этого: по нему слово находится в тексте фразы
  const nth = (sentence: number, i: number, text: string) =>
    (rows(db, 'SELECT count(*) AS c FROM tokens WHERE sentence = ? AND i < ? AND text = ?', [sentence, i, text])[0]?.c as number) ?? 0
  const meta = Object.fromEntries(rows(db, 'SELECT key, value FROM meta').map((r) => [r.key, r.value])) as Record<string, string>
  // одна строка words → слово своей части речи; поля части речи — JSON-колонки (tools/build.py)
  const json = (v: SqlValue | undefined) => JSON.parse(v as string) as unknown
  const words: Word[] = rows(db, `SELECT * FROM words WHERE level IS NOT NULL`).map((r) => {
    const base = {
      id: r.id as string,
      lemma: r.lemma as string,
      ru: r.ru as string | null,
      ipa: r.ipa as string | null,
      level: r.level as Level,
      freq: r.freq as number | null,
      skip: json(r.skip) as Word['skip'],
    }
    switch (r.pos) {
      case 'noun':
        return { ...base, pos: 'noun', gender: json(r.gender) as Noun['gender'], plural: json(r.plural) as Noun['plural'], number: r.number as Noun['number'] }
      case 'verb':
        return { ...base, pos: 'verb', pres: json(r.pres) as Verb['pres'], past: json(r.past) as Verb['past'], pp: json(r.pp) as Verb['pp'], aux: json(r.aux) as Verb['aux'], sep: r.sep === 1, imp: json(r.imp) as Verb['imp'], refl: r.refl === 1, asked: r.asked ? (json(r.asked) as Verb['asked']) : null, preterite: r.preterite === 1 }
      case 'adj':
      case 'conjunction':
      case 'question':
      case 'formula':
        return { ...base, pos: r.pos }
      default:
        // новая часть речи в базе без своего типа в Word — ошибка сразу, а не слово не той формы
        throw new Error(`words: неизвестная часть речи ${String(r.pos)} у ${base.id}`)
    }
  })
  // буква — с полями своей записи (tools/lib/letters.py); по уровню — первая
  const str = (v: SqlValue | undefined) => (v as string | null) ?? null
  const letters: Letter[] = rows(db, 'SELECT * FROM letters ORDER BY n').map((r) => ({
    id: r.id as string,
    pos: 'letter',
    lemma: (r.id as string).slice(2),
    graph: str(r.graph) ?? (r.id as string).slice(2),
    glyph: str(r.glyph),
    name: str(r.name),
    nameIpa: str(r.name_ipa),
    sound: str(r.sound),
    ipa: str(r.ipa),
    when: str(r.cond),
    near: json(r.near) as string[],
    like: json(r.similar) as string[],
    words: json(r.words) as Spot[],
    total: r.total as number,
    ok: r.ok as number,
    n: r.n as number,
    ru: null,
    level: 'A1',
    freq: null,
    skip: {},
  }))
  words.push(...letters)
  // клетка правила — с фразами (frames, tools/lib/cells.py) по порядку: первые — на знакомстве
  const frames = new Map<string, Frame[]>()
  for (const r of rows(db, `SELECT f.cell, f.gap_at, f.gap_len, f.mark_at, f.mark_len, f.words, f.buttons, f.right, f.why, s.id, s.de, s.ru, s.en
    FROM frames f JOIN sentences s ON s.n = f.sentence ORDER BY f.cell, f.i`)) {
    const cell = r.cell as string
    if (!frames.has(cell)) frames.set(cell, [])
    frames.get(cell)!.push({
      id: r.id as string,
      de: r.de as string,
      tr: (r.ru as string | null) ?? (r.en as string),
      gap: [r.gap_at as number, r.gap_len as number],
      mark: [r.mark_at as number, r.mark_len as number],
      words: json(r.words) as string[],
      buttons: r.buttons === null ? null : (json(r.buttons) as string[]),
      right: (r.right as string | null) ?? null,
      why: r.why as number,
    })
  }
  const cells: Cell[] = rows(db, 'SELECT * FROM cells ORDER BY n').map((r) => ({
    id: r.id as string,
    pos: 'cell',
    rule: r.rule as string,
    lemma: r.title as string,
    answer: r.answer as string,
    text: r.text as string,
    pairs: json(r.pairs) as [string, string][],
    why: json(r.why) as string[],
    frames: frames.get(r.id as string) ?? [],
    n: r.n as number,
    ru: null,
    level: 'A1',
    freq: null,
    skip: {},
  }))
  words.push(...cells)
  // ступень чисел (numbers, tools/lib/nums.py): числа и написания
  const nums: Num[] = rows(db, 'SELECT * FROM numbers ORDER BY n').map((r) => ({
    id: r.id as string,
    pos: 'num',
    lemma: r.title as string,
    text: r.text as string,
    shown: json(r.shown) as number[],
    words: json(r.words) as [number, string[]][],
    n: r.n as number,
    ru: null,
    level: 'A1',
    freq: null,
    skip: {},
  }))
  words.push(...nums)
  // готовые фразы модулей (docs/ex-phrasebook.md): текст и прямой перевод Tatoeba
  const phrases: Phrase[] = rows(db, 'SELECT * FROM phrases ORDER BY n').map((r) => ({
    id: r.id as string,
    pos: 'phrase',
    lemma: r.de as string,
    ru: r.ru as string,
    ipa: r.ipa as string | null,
    n: r.n as number,
    level: 'A1',
    freq: null,
    skip: {},
  }))
  words.push(...phrases)
  const nouns = words.filter((w): w is Noun => w.pos === 'noun')
  const themes: Theme[] = rows(db, 'SELECT id, title FROM themes ORDER BY n').map((r) => ({
    id: r.id as string,
    title: r.title as string,
    words: rows(db, 'SELECT word_id FROM theme_words WHERE theme = ? ORDER BY i', [r.id as string]).map((x) => x.word_id as string),
  }))
  const modules: Module[] = rows(db, 'SELECT * FROM modules ORDER BY n').map((r) => ({
    id: r.id as string,
    n: (r.n as number) + 1,
    title: r.title as string,
    goal: r.goal as string,
    items: json(r.items) as string[],
    opens: json(r.opens) as string[],
    dialog: json(r.dialog) as Scene[],
    sections: json(r.sections) as Section[],
    steps: json(r.steps) as string[][],
    read: json(r.read) as string[],
  }))
  return {
    meta,
    words,
    nouns,
    themes,
    modules,
    hint(wordId, field) {
      const [r] = rows(db, `SELECT r.text, r.value, r.n, r.ok AS good, r.sources, h.ok, h.head FROM hints h
        JOIN rules r ON r.id = h.rule_id WHERE h.word_id = ? AND h.field = ?`, [wordId, field])
      if (!r) return null
      return {
        text: r.text as string,
        value: r.value as string,
        share: (r.good as number) / (r.n as number),
        n: r.n as number,
        ok: r.ok === 1,
        head: r.head as string | null,
        sources: JSON.parse(r.sources as string) as Hint['sources'],
      }
    },
    example(wordId, field) {
      const [r] = rows(db, `SELECT s.n, s.de, s.ru, s.en, e.i, t.text, e.also, p.text AS ptext FROM examples e
        JOIN sentences s ON s.n = e.sentence JOIN tokens t ON t.sentence = s.n AND t.i = e.i
        LEFT JOIN tokens p ON p.sentence = s.n AND p.i = e.also
        WHERE e.word_id = ? AND e.field = ?`, [wordId, field])
      if (!r) return null
      const n = r.n as number
      const also = r.also === null ? undefined : { text: r.ptext as string, nth: nth(n, r.also as number, r.ptext as string) }
      return { de: r.de as string, tr: (r.ru as string | null) ?? (r.en as string), word: r.text as string, nth: nth(n, r.i as number, r.text as string), also }
    },
    cloze(wordId, field) {
      // подчёркнутое — вторая часть рамки (приставка, инфинитив модального), иначе само слово, если пропуск не оно
      const [r] = rows(db, `SELECT s.n, s.de, s.ru, s.en, c.gap, g.text AS gap_text, t.i, t.text FROM clozes c
        JOIN sentences s ON s.n = c.sentence JOIN tokens g ON g.sentence = s.n AND g.i = c.gap
        LEFT JOIN tokens t ON t.sentence = s.n AND (t.i = c.part OR (c.part IS NULL AND t.word_id = c.word_id AND t.i <> c.gap))
        WHERE c.word_id = ? AND c.field = ? ORDER BY t.i LIMIT 1`, [wordId, field])
      if (!r) return null
      const n = r.n as number
      return {
        de: r.de as string,
        tr: (r.ru as string | null) ?? (r.en as string),
        gap: { text: r.gap_text as string, nth: nth(n, r.gap as number, r.gap_text as string) },
        // слово, кроме пропуска, или вторая часть рамки; нет — пропуск и есть слово (множественное, спряжение)
        word: r.i === null ? null : { text: r.text as string, nth: nth(n, r.i as number, r.text as string) },
      }
    },
  }
}

export async function load(progress?: Progress): Promise<Data> {
  const have = await cached(__DB__)
  const [SQL, buf] = await Promise.all([initSqlJs({ locateFile: () => wasmUrl }), bytes(import.meta.env.BASE_URL + __DB__, progress, have)])
  return open(new SQL.Database(buf))
}
