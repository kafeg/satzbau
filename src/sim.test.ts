// Прогон ученика на 120 дней по настоящей базе и ядру урока (сначала `npm run data`). Проверяет подачи,
// урок, повторы и перенос журнала; и что слова других частей речи в базе не меняют уроки существительных.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import initSqlJs, { type Database } from 'sql.js'
import { expect, test } from 'vitest'
import { EXERCISES } from './core/exercises/index.ts'
import { ORDER } from './core/exercises/gender.ts'
import { right as plRight, typesFor, plural as plEx } from './core/exercises/plural.ts'
import { type Card, type Step, build, freshToday, overview, steps } from './core/lesson.ts'
import { pool } from './core/pool.ts'
import { answer, cards as lessonCards, current, done, next, start } from './core/run.ts'
import { type Memory, apply, dueIn, empty, init, replay } from './core/srs.ts'
import type { Answer, How, Level } from './core/types.ts'
import { type Data, open } from './store/db.ts'
import { parse } from './store/transfer.ts'

const DAY = 86_400_000
const DAYS = 120

function simulate(data: Data) {
  // детерминированная случайность
  let seed = 42
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  const T0 = new Date(2026, 6, 1, 0, 0).getTime()

  // у каждого слова для каждого упражнения правильный ответ есть среди вариантов
  for (const w of data.nouns) {
    if (plEx.fits(w)) expect(typesFor(w.lemma).some((t) => plRight(w, t)), w.lemma).toBe(true)
  }

  // ученик: сколько раз верно ответил по карточке
  const skill = new Map<string, number>()
  const hintOk = (wid: string, f: string) => data.hint(wid, f)?.ok === true
  const pOk = (c: Card, how: How, overdue: number) => {
    const s = skill.get(`${c.ex.id} ${c.word.id}`) ?? 0
    let p = s === 0 ? (c.ex.id === 'gender' ? (hintOk(c.word.id, 'gender') ? 0.75 : 0.4) : hintOk(c.word.id, 'plural') ? 0.6 : 0.3) : 0.95 - 0.4 * 0.6 ** s
    if (overdue > 7) p -= 0.1
    if (how === 'phrase') p += 0.03
    return Math.max(0.05, Math.min(0.98, p))
  }
  const can = (how: How, c: Card) => how !== 'phrase' || !!data.cloze(c.word.id, c.ex.id)

  let mem: Memory = empty()
  const journal: Answer[] = []
  const issues: string[] = []
  const days: Record<string, unknown>[] = []
  let level: Level = 'A1'

  for (let d = 0; d < DAYS; d++) {
    const day0 = T0 + d * DAY + 19 * 3600_000
    const skip = (d >= 60 && d <= 66) || rnd() < 0.1
    if (d === 75) level = 'A2'
    const words = pool(data.nouns, level)
    const ov0 = overview(words, EXERCISES, mem, day0)
    const row: Record<string, number | string | boolean> = { d, level, skip, due: ov0.due.length, fresh: freshToday(ov0), lessons: 0, cards: 0, ok: 0, word: 0, phrase: 0, board: 0, boardSteps: 0, retries: 0, extra: 0 }
    if (!skip) {
      let t = day0
      for (let k = 0; k < 8; k++) {
        const only = d % 5 === 0 && k === 0 ? 'gender' : undefined
        const exs = only ? EXERCISES.filter((e) => e.id === only) : EXERCISES
        const ov = overview(words, exs, mem, t)
        let extra = 0
        let cards = build(ov, rnd, 0)
        if (cards.length === 0 && ov.fresh.length > 0 && rnd() < 0.3 && (row.extra as number) === 0) {
          extra = 10
          cards = build(ov, rnd, extra)
          row.extra = cards.length
        }
        if (cards.length === 0) break
        // одно слово — один раз за урок
        const ids = cards.map((c) => c.word.id)
        if (new Set(ids).size !== ids.length) issues.push(`d${d}: слово дважды в уроке`)
        const ss = steps(cards, mem, can)
        for (const s of ss) {
          if (s.cards.some((c) => c.fresh) && s.how !== 'word') issues.push(`d${d}: новое не основной подачей (${s.how})`)
          if (s.how === 'phrase' && !data.cloze(s.cards[0]!.word.id, s.cards[0]!.ex.id)) issues.push(`d${d}: phrase без фразы`)
          if (s.how === 'board' && (s.cards.length !== 6 || s.cards.some((c) => c.ex.id !== 'gender'))) issues.push(`d${d}: раскладка не из шести повторов рода`)
          if (s.how !== 'board' && s.cards.length !== 1) issues.push(`d${d}: шаг ${s.how} из ${s.cards.length} карточек`)
        }
        let l = start(ss)
        while (!done(l)) {
          const s: Step = current(l)!
          const oks = s.cards.map((c) => rnd() < pOk(c, s.how, -(dueIn(mem, c.ex.id, c.word.id, t) ?? 0)))
          if (s.retry && s.how !== 'word') issues.push(`d${d}: повтор ошибки не основной подачей`)
          if (!s.retry) {
            row[s.how] = (row[s.how] as number) + s.cards.length
            if (s.how === 'board') row.boardSteps = (row.boardSteps as number) + 1
            s.cards.forEach((c, i) => {
              const g = c.ex.id === 'gender' ? (oks[i] ? c.word.gender[0]! : ORDER.find((x) => !c.word.gender.includes(x))!) : 'e'
              const a: Answer = { t, ex: c.ex.id, word: c.word.id, ok: oks[i] ? 1 : 0, given: g, how: s.how }
              journal.push(a)
              mem = apply(mem, a)
              if (oks[i]) skill.set(`${c.ex.id} ${c.word.id}`, (skill.get(`${c.ex.id} ${c.word.id}`) ?? 0) + 1)
              t += 6000
            })
          } else row.retries = (row.retries as number) + 1
          l = next(answer(l, oks))
        }
        row.lessons = (row.lessons as number) + 1
        row.cards = (row.cards as number) + lessonCards(l).length
        row.ok = (row.ok as number) + lessonCards(l).length - l.wrong.length
        t += 60_000
      }
    }
    const end = overview(words, EXERCISES, mem, day0 + 4 * 3600_000)
    Object.assign(row, { learned: end.words.learned, learning: end.words.learning, untouched: end.words.untouched, dueLeft: end.due.length })
    days.push(row)
  }

  return { journal, issues, mem, days }
}

let SQL: Awaited<ReturnType<typeof initSqlJs>>
const base = (): Database => new SQL.Database(gunzipSync(readFileSync('build/satzbau.sqlite.gz')))

test('ученик 120 дней', async () => {
  await init()
  SQL = await initSqlJs()
  const { journal, issues, mem } = simulate(open(base()))
  // журнал проигрывается так же, как копился; перенос файлом сохраняет подачу
  const again = replay(journal)
  expect([...again.cards.keys()].sort()).toEqual([...mem.cards.keys()].sort())
  const file = new File([JSON.stringify({ format: 1, app: 'satzbau', saved: '', answers: journal })], 'x.json')
  const back = await parse(file)
  expect(back).toEqual(journal)

  expect(issues).toEqual([])
}, 600_000)

test('глаголы в базе не меняют уроки существительных: журнал тот же, что без строк глаголов', async () => {
  await init()
  SQL ??= await initSqlJs()
  const db = base()
  expect(db.exec("SELECT count(*) FROM words WHERE pos = 'verb'")[0]!.values[0]![0]).toBeGreaterThan(700)
  const withVerbs = simulate(open(db)).journal
  db.run("DELETE FROM words WHERE pos = 'verb'")
  expect(simulate(open(db)).journal).toEqual(withVerbs)
}, 600_000)
