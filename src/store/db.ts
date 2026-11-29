// Единственный модуль, который читает базу (docs/data-model.md, «База приложения»).
// База только читается: sql.js держит её в памяти, офлайн — в кэше поставленной версии (store/offline.ts).
import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import type { Cloze, Example, Hint, Level, Noun, Theme, Verb, Word } from '../core/types.ts'
import { cached } from './offline.ts'

export type Data = {
  meta: Record<string, string>
  // слова курса всех частей речи, одним чтением таблицы words; кому какое упражнение подходит — решает fits
  words: Word[]
  // существительные из words — экранам, которые пока знают только их
  nouns: Noun[]
  // темы по порядку, слова темы — в порядке показа
  themes: Theme[]
  // сначала фразы с переводом человека, среди них — самая короткая; токен слова с признаками morph («Number=Sing»):
  // для рода — в единственном (во множественном род не виден), для множественного — во множественном, для спряжения —
  // лицо в Präsens; part — отделяемая приставка глагола: её токен после глагола выделяется тоже
  example(wordId: string, morph: string[], part?: string): Example | null
  // фраза для подачи «во фразе» по полю слова (tools/clozes.py) или null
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
      level: r.level as Level,
      freq: r.freq as number | null,
      skip: json(r.skip) as Word['skip'],
    }
    switch (r.pos) {
      case 'noun':
        return { ...base, pos: 'noun', gender: json(r.gender) as Noun['gender'], plural: json(r.plural) as Noun['plural'], number: r.number as Noun['number'] }
      case 'verb':
        return { ...base, pos: 'verb', pres: json(r.pres) as Verb['pres'], past: json(r.past) as Verb['past'], pp: json(r.pp) as Verb['pp'], aux: json(r.aux) as Verb['aux'], sep: r.sep === 1, imp: json(r.imp) as Verb['imp'], refl: r.refl === 1, asked: r.asked ? (json(r.asked) as Verb['asked']) : null }
      default:
        // новая часть речи в базе без своего типа в Word — ошибка сразу, а не слово не той формы
        throw new Error(`words: неизвестная часть речи ${String(r.pos)} у ${base.id}`)
    }
  })
  const nouns = words.filter((w): w is Noun => w.pos === 'noun')
  const themes: Theme[] = rows(db, 'SELECT id, title FROM themes ORDER BY n').map((r) => ({
    id: r.id as string,
    title: r.title as string,
    words: rows(db, 'SELECT word_id FROM theme_words WHERE theme = ? ORDER BY i', [r.id as string]).map((x) => x.word_id as string),
  }))
  return {
    meta,
    words,
    nouns,
    themes,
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
    example(wordId, morph, part) {
      const like = morph.map(() => ' AND m.morph LIKE ?').join('')
      // с приставкой — только фраза, где она стоит после глагола отдельным токеном
      const prt = part ? ' AND p.i IS NOT NULL' : ''
      // личная форма глагола: не Imperativ, который разметка путает с Präsens («Steht auf, Brüder!»), — без «!» и не
      // глаголом первым в утверждении (как фраза для пропуска, tools/clozes.py)
      const imp = morph.includes('VerbForm=Fin') ? " AND s.de NOT LIKE '%!' AND NOT (t.i = 0 AND s.de NOT LIKE '%?')" : ''
      const [r] = rows(db, `SELECT s.n, s.de, s.ru, s.ru_by, s.en, s.en_by, t.i, t.text, max(p.i) AS pi FROM tokens t
        JOIN sentences s ON s.n = t.sentence JOIN morphs m ON m.n = t.morph
        LEFT JOIN tokens p ON p.sentence = t.sentence AND p.i > t.i AND p.text = ?
        WHERE t.word_id = ?${like}${prt}${imp} GROUP BY s.n, t.i
        ORDER BY s.ru_by LIKE 'tatoeba:%' DESC, s.len, s.n LIMIT 1`, [part ?? '', wordId, ...morph.map((x) => `%${x}%`)])
      if (!r) return null
      const n = r.n as number
      const also = r.pi === null ? undefined : { text: part!, nth: nth(n, r.pi as number, part!) }
      return { de: r.de as string, tr: (r.ru as string | null) ?? (r.en as string), word: r.text as string, nth: nth(n, r.i as number, r.text as string), also }
    },
    cloze(wordId, field) {
      const [r] = rows(db, `SELECT s.n, s.de, s.ru, s.en, c.gap, g.text AS gap_text, t.i, t.text FROM clozes c
        JOIN sentences s ON s.n = c.sentence JOIN tokens g ON g.sentence = s.n AND g.i = c.gap
        LEFT JOIN tokens t ON t.sentence = s.n AND t.word_id = c.word_id AND t.i <> c.gap
        WHERE c.word_id = ? AND c.field = ? ORDER BY t.i LIMIT 1`, [wordId, field])
      if (!r) return null
      const n = r.n as number
      return {
        de: r.de as string,
        tr: (r.ru as string | null) ?? (r.en as string),
        gap: { text: r.gap_text as string, nth: nth(n, r.gap as number, r.gap_text as string) },
        // слово, кроме пропуска; нет — пропуск и есть слово (множественное)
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
