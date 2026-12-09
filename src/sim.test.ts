// Прогон ученика на 120 дней по настоящей базе и ядру урока (сначала `npm run data`). Ученик идёт по курсу, как в
// приложении: новое — только из открытых модулей. Прогоны по уровню и темам проверяют подачи, урок, повторы и перенос
// журнала у всех упражнений реестра, пока курс открывает не все; и что глаголы в базе не меняют уроки упражнений на
// существительные.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import initSqlJs, { type Database } from 'sql.js'
import { expect, test } from 'vitest'
import { type AnyExercise, quiz } from './core/exercises/exercise.ts'
import { EXERCISES } from './core/exercises/index.ts'
import { answerOf } from './core/asked.ts'
import { NAME, sounds } from './core/exercises/alphabet.ts'
import { near, wordOf } from './core/exercises/num.ts'
import { frameOf, rightOf } from './core/cell.ts'
import { ANSWERS } from './core/exercises/neg.ts'
import { ENDINGS } from './core/exercises/adj.ts'
import { ORDER } from './core/exercises/gender.ts'
import { type ImpPerson, impOptions, right as impRight } from './core/exercises/imp.ts'
import { AUX, right as perfRight } from './core/exercises/perf.ts'
import { right as plRight, typesFor, plural as plEx } from './core/exercises/plural.ts'
import { words as wordsEx } from './core/exercises/words.ts'
import { type Card, type Question, type Step, arrange, build, checkup, exam, fieldOf, freshToday, overview, practice, questions, results, steps, varyOf, whole } from './core/lesson.ts'
import { pool } from './core/pool.ts'
import { TESTS, current as moduleOf, parts, upTo } from './core/course.ts'
import { answer, cards as lessonCards, count, current, done, next, start } from './core/run.ts'
import { type Memory, apply, dueIn, empty, init, replay } from './core/srs.ts'
import { type Answer, type How, type Theme, type Word, askOf, texted } from './core/types.ts'
import { type Person, at, formsOf } from './core/verb.ts'
import { type Data, open } from './store/db.ts'
import { parse } from './store/transfer.ts'
import { DEFAULTS, type Prefs } from './core/settings.ts'

const DAY = 86_400_000
const DAYS = 120

// ответ ученика на строку шага: верный или первый неверный вариант (у глагола с одной формой на все лица — верный);
// письмом — верное написание или оно без последней буквы
function reply({ card: c, q }: Question, ok: boolean, how: How): unknown {
  const w = c.word
  // знакомство: ответ — «Дальше», без значения
  if (askOf(how) === 'intro') return null
  if (texted(how)) {
    const f = c.ex.text!.forms(w, q, how)[0]!
    return ok ? f : f.slice(0, -1)
  }
  if (c.ex.id === 'words') return ok ? w.id : 'n:—'
  if (c.ex.id === 'phrasebook') return ok ? w.id : 't:—'
  if (c.ex.id === 'gender' && w.pos === 'noun') return ok ? w.gender[0]! : (ORDER.find((x) => !w.gender.includes(x)) ?? w.gender[0]!)
  if (c.ex.id === 'plural' && w.pos === 'noun') return typesFor(w.lemma).find((t) => plRight(w, t, how) === ok) ?? typesFor(w.lemma)[0]
  if ((c.ex.id === 'conj' || c.ex.id === 'pret') && w.pos === 'verb') {
    const t = c.ex.id === 'conj' ? 'pres' : 'past'
    const mine = w[t][at(q as Person)]!
    return { p: q, f: ok ? mine[0] : (formsOf(w, t).find((f) => !mine.includes(f)) ?? mine[0]) }
  }
  if (c.ex.id === 'imp' && w.pos === 'verb') {
    const f = impOptions(w).find((x) => impRight(w, { p: q as ImpPerson, f: x }) === ok) ?? impOptions(w)[0]!
    return { p: q, f }
  }
  // Perfekt кнопками: неверно — другой вспомогательный (у глагола с двумя без фразы оба верны — верный)
  if (c.ex.id === 'perf' && w.pos === 'verb') return { aux: AUX.find((x) => perfRight(w, { aux: x, pp: null }, how) === ok) ?? w.aux[0], pp: null }
  // алфавит: неверно — первый вариант не той буквы (на слух другой; у названия — похожее название), у «как читается» —
  // другой звук
  if (c.ex.id === 'alphabet' && w.pos === 'letter' && how === 'word') return answerOf(q!, ok ? w.sound! : sounds(w)[1]!)
  if (c.ex.id === 'alphabet' && w.pos === 'letter') return answerOf(q!, ok ? w.graph : q === NAME ? w.like[0]! : w.near[0]!)
  // числа: на слух — цифры, кнопками — слово; неверно — первое похожее число
  if (c.ex.id === 'num' && w.pos === 'num') {
    const n = ok ? Number(q) : near(Number(q))[0]!
    return answerOf(q!, askOf(how) === 'listen' ? String(n) : wordOf(n))
  }
  // nicht или kein: неверно — другая кнопка
  if (c.ex.id === 'neg' && w.pos === 'cell') return answerOf(q!, ok ? w.answer : ANSWERS.find((x) => x !== w.answer)!)
  // Nominativ или Akkusativ, ein, mein, dieser, am, um, im, aber или sondern: неверно — другая кнопка
  if ((c.ex.id === 'case' || c.ex.id === 'det' || c.ex.id === 'time' || c.ex.id === 'sondern') && w.pos === 'cell') return answerOf(q!, ok ? rightOf(w, q) : frameOf(w, q)!.buttons!.find((x) => x !== rightOf(w, q))!)
  // окончания прилагательных: неверно — другое окончание
  if (c.ex.id === 'adj' && w.pos === 'cell') return answerOf(q!, ok ? rightOf(w, q) : ENDINGS.find((x) => x !== rightOf(w, q))!)
  throw new Error(`нет ответа для ${c.ex.id}`)
}

// что учим в день d: пул, открытые упражнения и подпись дня. Журнал — всё, что ученик ответил до этого дня
type Plan = (d: number, journal: Answer[]) => { words: Word[]; open: (ex: AnyExercise) => boolean; label: string }

// по уровню (A2 с 75-го дня) и теме (нет — все темы), всё открыто: так у прогона есть все упражнения реестра
const byLevel =
  (data: Data, topic: (d: number) => Theme | undefined = () => undefined): Plan =>
  (d) => {
    const level = d < 75 ? 'A1' : 'A2'
    return { words: pool(data.words, level, topic(d)), open: () => true, label: level }
  }

// по курсу, как в приложении (App): пул — элементы модулей 1…n, открыты упражнения из opens. Ученик берёт следующий
// модуль, когда начал все элементы текущего
function byCourse(data: Data): Plan {
  const byId = new Map(data.words.map((w) => [w.id, w]))
  let n = 1
  return (_, journal) => {
    const begun = new Set(journal.map((a) => a.word))
    if (n < data.modules.length && moduleOf(data.modules, n)!.items.every((id) => begun.has(id))) n++
    const { items, opens } = upTo(data.modules, n)
    return { words: items.flatMap((id) => byId.get(id) ?? []), open: (ex) => opens.has(ex.id), label: `М${n}` }
  }
}

// set — настройки занятия, как их передаёт приложение
function simulate(data: Data, exercises: AnyExercise[] = EXERCISES, set: Pick<Prefs, 'perDay' | 'size' | 'vary' | 'write' | 'speak'> = DEFAULTS, plan: Plan = byLevel(data)) {
  // детерминированная случайность
  let seed = 42
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  const T0 = new Date(2026, 6, 1, 0, 0).getTime()
  for (const ex of EXERCISES) ex.use?.(data.words, data.themes)
  // вход — у уроков одного упражнения тот же (как в приложении)
  const gate = exercises.filter((e) => e.entry)

  // у каждого слова для каждого упражнения правильный ответ есть среди вариантов
  for (const w of data.nouns) {
    if (plEx.fits(w)) expect(typesFor(w.lemma).some((t) => plRight(w, t, 'word')), w.lemma).toBe(true)
  }

  // ученик: сколько раз верно ответил по карточке
  const skill = new Map<string, number>()
  const hintOk = (wid: string, f: string) => data.hint(wid, f)?.ok === true
  const pOk = (c: Card, how: How, overdue: number) => {
    const s = skill.get(`${c.ex.id} ${c.word.id}`) ?? 0
    const first = c.ex.id === 'gender' ? (hintOk(c.word.id, 'gender') ? 0.75 : 0.4) : c.ex.id === 'plural' ? (hintOk(c.word.id, 'plural') ? 0.6 : 0.3) : 0.7
    let p = s === 0 ? first : 0.95 - 0.4 * 0.6 ** s
    if (overdue > 7) p -= 0.1
    if (askOf(how) === 'phrase') p += 0.03
    // написать или сказать труднее, чем узнать среди кнопок
    if (texted(how)) p -= 0.1
    return Math.max(0.05, Math.min(0.98, p))
  }
  const can = (how: How, c: Card) => askOf(how) !== 'phrase' || !!data.cloze(c.word.id, fieldOf(c))
  // подачи по упражнениям: ex how → число строк журнала
  const hows = new Map<string, number>()

  // ученик, который угадывает по месту кнопки: у спряжения жмёт то место, где верный ответ этого лица был в прошлый раз
  const place = new Map<string, number>()
  const byPlace = { hit: 0, n: 0 }
  let mem: Memory = empty()
  const journal: Answer[] = []
  const issues: string[] = []
  const days: Record<string, unknown>[] = []

  for (let d = 0; d < DAYS; d++) {
    const day0 = T0 + d * DAY + 19 * 3600_000
    const skip = (d >= 60 && d <= 66) || rnd() < 0.1
    const { words, open: isOpen, label } = plan(d, journal)
    const ov0 = overview(words, data.words, exercises, mem, day0, set.perDay, gate, isOpen)
    const row: Record<string, number | string | boolean> = { d, plan: label, skip, due: ov0.due.length, fresh: freshToday(ov0), lessons: 0, cards: 0, ok: 0, word: 0, phrase: 0, board: 0, ru: 0, listen: 0, intro: 0, 'ru+write': 0, 'ru+speak': 0, 'word+write': 0, 'phrase+write': 0, 'word+speak': 0, 'phrase+speak': 0, boardSteps: 0, retries: 0, extra: 0 }
    if (!skip) {
      let t = day0
      for (let k = 0; k < 8; k++) {
        // урок одного упражнения — только открытого (закрытое на главной без кнопки)
        const one = k === 0 && d % 5 === 0 ? 'gender' : k === 0 && d % 5 === 2 ? 'conj' : undefined
        const only = exercises.find((e) => e.id === one && isOpen(e))?.id
        const exs = only ? exercises.filter((e) => e.id === only) : exercises
        if (exs.length === 0) break
        const ov = overview(words, data.words, exs, mem, t, set.perDay, gate, isOpen)
        let extra = 0
        let cards = build(ov, set.size, rnd)
        if (cards.length === 0 && ov.fresh.length > 0 && rnd() < 0.3 && (row.extra as number) === 0) {
          extra = 10
          cards = build(ov, set.size, rnd, extra)
          row.extra = cards.length
        }
        if (cards.length === 0) break
        // одно слово — один раз за урок
        const ids = cards.map((c) => c.word.id)
        if (new Set(ids).size !== ids.length) issues.push(`d${d}: слово дважды в уроке`)
        const ss = steps(cards, mem, can, varyOf(set), rnd)
        // счётчик урока — по карточкам: знаменатель — карточки урока, при большом долге — настройка «Карточек в уроке»
        if (count(start(ss)).total !== cards.length) issues.push(`d${d}: знаменатель счётчика ${count(start(ss)).total} при ${cards.length} карточках`)
        if (ov.due.length >= 2 * set.size && cards.length !== set.size) issues.push(`d${d}: урок ${cards.length} при настройке ${set.size}`)
        for (const s of ss) {
          const [c] = s.cards
          if (s.cards.some((x) => x.fresh) && s.how !== c!.ex.hows[0]) issues.push(`d${d}: новое не основной подачей (${s.how})`)
          if (askOf(s.how) === 'phrase' && !data.cloze(c!.word.id, fieldOf(c!))) issues.push(`d${d}: phrase без фразы`)
          if ((c!.ex.id === 'conj' || c!.ex.id === 'imp') && !c!.q) issues.push(`d${d}: у ${c!.ex.id} нет лица`)
          // nicht или kein: фраза — из слов, прошедших вход (или та же после ошибки)
          if (c!.ex.id === 'neg' && !c!.open?.includes(c!.q!) && !journal.some((a) => a.ex === 'neg' && a.word === c!.word.id && !a.ok && a.given.startsWith(`${c!.q}|`)))
            issues.push(`d${d}: фраза ${c!.q} не из пройденных слов`)
          const words6 = s.cards.length === 6 && s.cards.every((x) => x.ex.id === 'gender')
          const persons = s.cards.length === 1 && !!c!.ex.asks
          if (s.how === 'board' && !words6 && !persons) issues.push(`d${d}: раскладка не из шести повторов рода и не «все лица»`)
          if (s.how !== 'board' && s.cards.length !== 1) issues.push(`d${d}: шаг ${s.how} из ${s.cards.length} карточек`)
        }
        let l = start(ss)
        while (!done(l)) {
          const s: Step = current(l)!
          const qs = questions(s)
          const [one] = s.cards
          if (s.how !== 'board' && one!.ex.id === 'conj' && one!.word.pos === 'verb' && one!.q) {
            const w = one!.word
            const q = one!.q
            const spot = arrange(formsOf(w), s.mix).findIndex((f) => w.pres[at(q as Person)]!.includes(f))
            if (place.has(q)) {
              byPlace.n++
              if (place.get(q) === spot) byPlace.hit++
            }
            place.set(q, spot)
          }
          // ошибается ученик по карточке: у «все лица» — в одной строке
          const cardOk = new Map(s.cards.map((c) => [c, rnd() < pOk(c, s.how, -(dueIn(mem, c.ex.id, c.word.id, t) ?? 0))]))
          const wrongRow = new Map(s.cards.map((c) => [c, qs.findIndex((x) => x.card === c) + Math.floor(rnd() * qs.filter((x) => x.card === c).length)]))
          const as = qs.map((x, k) => reply(x, cardOk.get(x.card)! || wrongRow.get(x.card) !== k, s.how))
          const res = results(s, as)
          // повтор ошибки — основной подачей или подачей повтора упражнения (Exercise.again)
          const ex0 = s.cards[0]!.ex
          const again = new Set([quiz(ex0), ...ex0.hows.map((h) => ex0.again?.(h) ?? quiz(ex0))])
          if (s.retry && !again.has(s.how)) issues.push(`d${d}: повтор ошибки не основной подачей с вопросом`)
          if (!s.retry && !s.cards[0]!.fresh && askOf(s.how) === 'intro') issues.push(`d${d}: знакомство в повторе`)
          if (s.retry && s.cards[0]!.ex.id === 'conj' && !s.cards[0]!.q) issues.push(`d${d}: повтор спряжения без лица`)
          if (!s.retry) {
            row[s.how] = (row[s.how] as number) + s.cards.length
            if (s.how === 'board') row.boardSteps = (row.boardSteps as number) + 1
            for (const r of res) {
              const c = r.card
              const a: Answer = { t, ex: c.ex.id, word: c.word.id, ok: r.ok ? 1 : 0, given: r.given, how: s.how }
              hows.set(`${c.ex.id} ${s.how}`, (hows.get(`${c.ex.id} ${s.how}`) ?? 0) + 1)
              journal.push(a)
              mem = apply(mem, a)
              if (r.ok) skill.set(`${c.ex.id} ${c.word.id}`, (skill.get(`${c.ex.id} ${c.word.id}`) ?? 0) + 1)
              t += 6000
            }
          } else row.retries = (row.retries as number) + 1
          l = next(answer(l, res.map((r) => r.ok), res.map((r) => r.q)))
        }
        row.lessons = (row.lessons as number) + 1
        row.cards = (row.cards as number) + lessonCards(l).length
        row.ok = (row.ok as number) + lessonCards(l).length - l.wrong.length
        t += 60_000
      }
    }
    const end = overview(words, data.words, exercises, mem, day0 + 4 * 3600_000, set.perDay, gate, isOpen)
    Object.assign(row, { learned: end.words.learned, learning: end.words.learning, untouched: end.words.untouched, dueLeft: end.due.length })
    days.push(row)
  }

  return { journal, issues, mem, days, hows, byPlace }
}

let SQL: Awaited<ReturnType<typeof initSqlJs>>
// ученик проходит модуль 1 по шагам курса (App): каждая часть — занятие по всем её элементам, потом домашка и итог;
// отвечает верно
test('модуль 1 по частям: занятие части — все её элементы, домашка — каждый элемент модуля один раз, тесты — каждый в одном', async () => {
  await init()
  SQL ??= await initSqlJs()
  const data = open(base())
  for (const ex of EXERCISES) ex.use?.(data.words, data.themes)
  const byId = new Map(data.words.map((w) => [w.id, w]))
  const m1 = data.modules[0]!
  const { opens } = upTo(data.modules, 1)
  const isOpen = (ex: AnyExercise) => opens.has(ex.id)
  const gate = EXERCISES.filter((e) => e.entry)
  const can = (how: How, c: Card) => askOf(how) !== 'phrase' || !!data.cloze(c.word.id, fieldOf(c))
  let seed = 7
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  let mem: Memory = empty()
  let t = new Date(2026, 6, 1, 19, 0).getTime()
  const run = (ss: Step[]) => {
    let l = start(ss)
    while (!done(l)) {
      const s = current(l)!
      const res = results(s, questions(s).map((q) => reply(q, true, s.how)))
      for (const r of res) mem = apply(mem, { t: (t += 6000), ex: r.card.ex.id, word: r.card.word.id, ok: r.ok ? 1 : 0, given: r.given, how: s.how })
      l = next(answer(l, res.map((r) => r.ok), res.map((r) => r.q)))
    }
    return l
  }
  // части в один день: лимит новых в день занятию части не мешает
  const ps = parts(m1)
  expect(ps.flatMap((p) => p.items).sort()).toEqual([...m1.items].sort())
  for (const p of ps) {
    const ws = p.items.map((id) => byId.get(id)!)
    const cards = whole(overview(ws, ws, EXERCISES, mem, t, ws.length, gate, isOpen))
    expect(cards.filter((c) => c.fresh).map((c) => c.word.id).sort(), p.sections[0]!.id).toEqual([...p.items].sort())
    run(steps(cards, mem, can, varyOf(DEFAULTS), rnd))
  }
  // домашка: каждый элемент — одна карточка
  const ws = m1.items.map((id) => byId.get(id)!)
  const cards = practice(ws, EXERCISES, mem, isOpen, rnd)
  expect(cards.map((c) => c.word.id).sort()).toEqual([...m1.items].sort())
  expect(cards.every((c) => !c.fresh)).toBe(true)
  // тесты: элемент — в одном тесте, каждый один раз без знакомства; подача теста, где её у элемента нет — основная
  const tested: string[] = []
  for (const tt of TESTS) {
    const cs = exam(ws, EXERCISES.filter((e) => tt.exs.includes(e.id)), isOpen)
    const ss = checkup(cs, can, rnd, tt.how)
    expect(ss.length, tt.id).toBe(cs.length)
    expect(ss.filter((s) => s.how !== tt.how && s.cards[0]!.ex.has?.(s.cards[0]!.word, tt.how) !== false).map((s) => s.cards[0]!.word.id), tt.id).toEqual([])
    expect(ss.filter((s) => s.how !== tt.how).every((s) => s.how === quiz(s.cards[0]!.ex))).toBe(true)
    expect(lessonCards(run(ss)).length).toBe(cs.length)
    tested.push(...cs.map((c) => c.word.id))
  }
  expect(tested.sort()).toEqual([...m1.items].sort())
}, 120_000)

const base = (): Database => new SQL.Database(gunzipSync(readFileSync('build/satzbau.sqlite.gz')))

test('ученик 120 дней по курсу: новое — только из открытых модулей, упражнения — только открытые, повторы идут', async () => {
  await init()
  SQL ??= await initSqlJs()
  const data = open(base())
  const { journal, issues, days } = simulate(data, EXERCISES, DEFAULTS, byCourse(data))
  expect(issues).toEqual([])
  const all = upTo(data.modules, data.modules.length)
  // все открытые упражнения в ходу, закрытых нет; все элементы курса начаты, других нет
  expect(new Set(journal.map((a) => a.ex))).toEqual(all.opens)
  expect(new Set(journal.map((a) => a.word))).toEqual(new Set(all.items))
  // модуль n + 1 начинается, только когда начаты все элементы модуля n
  const first = new Map<string, number>()
  for (const a of journal) if (!first.has(a.word)) first.set(a.word, a.t)
  for (const [i, m] of data.modules.slice(1).entries()) {
    const done = Math.max(...data.modules[i]!.items.map((id) => first.get(id)!))
    expect(Math.min(...m.items.map((id) => first.get(id)!)), m.id).toBeGreaterThan(done)
  }
  // курс пройден — повторы идут дальше: в последние 30 дней уроки есть, новых нет
  const late = days.filter((r) => (r.d as number) >= DAYS - 30)
  expect(late.reduce((k, r) => k + (r.cards as number), 0)).toBeGreaterThan(0)
  expect(late.every((r) => r.fresh === 0)).toBe(true)
}, 600_000)

test('ученик 120 дней по уровню: все упражнения реестра', async () => {
  await init()
  SQL = await initSqlJs()
  const data = open(base())
  const { journal, issues, mem, hows, byPlace } = simulate(data)
  // по месту кнопки спряжения не угадать: при постоянном порядке (по лицам) это почти всегда верно; выборка — от 300
  // повторов лица: новые места при долге идут частям речи по кругу, глаголы не ждут букв и существительных
  expect(byPlace.n).toBeGreaterThan(300)
  expect(byPlace.hit / byPlace.n).toBeLessThan(0.45)
  // доли подач по упражнениям — для docs/app.md, «Подача»
  for (const ex of EXERCISES) {
    const mine = [...hows].filter(([k]) => k.startsWith(`${ex.id} `))
    const n = mine.reduce((a, [, v]) => a + v, 0)
    console.log(ex.id, n, mine.map(([k, v]) => `${k.split(' ')[1]} ${Math.round((100 * v) / n)}%`).join(', '))
  }
  for (const ex of ['conj', 'imp']) for (const how of ['board', 'phrase']) expect(journal.some((a) => a.ex === ex && a.how === how), `${ex} ${how}`).toBe(true)
  expect(journal.some((a) => a.ex === 'perf' && a.how === 'phrase'), 'perf phrase').toBe(true)
  for (const ex of ['plural', 'conj', 'imp', 'perf']) for (const how of ['word+write', 'phrase+write', 'word+speak', 'phrase+speak']) expect(journal.some((a) => a.ex === ex && a.how === how), `${ex} ${how}`).toBe(true)
  // Museum → Museen: форма вне типов, во «Множественном» не спрашивается
  expect(journal.some((a) => a.ex === 'plural' && a.word === 'n:Museum')).toBe(false)
  // после ошибки спряжения и Imperativ следующий ответ карточки — то же лицо
  const byCard = new Map<string, Answer[]>()
  for (const a of journal.filter((x) => x.ex === 'conj' || x.ex === 'imp')) byCard.set(`${a.ex} ${a.word}`, [...(byCard.get(`${a.ex} ${a.word}`) ?? []), a])
  for (const xs of byCard.values())
    for (let i = 1; i < xs.length; i++)
      if (!xs[i - 1]!.ok && xs[i]!.how !== 'board') expect(xs[i]!.given.split(':')[0], xs[i]!.word).toBe(xs[i - 1]!.given.split(/[: ]/)[0])
  // алфавит: все записи начаты, вопрос и названием, и словом; после ошибки — тот же вопрос той же подачей
  const abc = journal.filter((a) => a.ex === 'alphabet')
  expect(new Set(abc.map((a) => a.word)).size).toBe(data.words.filter((w) => w.pos === 'letter').length)
  expect(abc.some((a) => a.given.startsWith(`${NAME}|`))).toBe(true)
  expect(abc.some((a) => a.given.startsWith('n:'))).toBe(true)
  const byLetter = new Map<string, Answer[]>()
  for (const a of abc.filter((x) => x.how !== 'intro')) byLetter.set(a.word, [...(byLetter.get(a.word) ?? []), a])
  for (const xs of byLetter.values())
    for (let i = 1; i < xs.length; i++)
      if (!xs[i - 1]!.ok && xs[i]!.how === xs[i - 1]!.how)
        expect(xs[i]!.given.split('|')[0], xs[i]!.word).toBe(xs[i - 1]!.given.split('|')[0])
  // клетки правила (nicht или kein, Nominativ или Akkusativ, окончания): все начаты; после ошибки — та же фраза, после верного ответа — другая
  for (const rule of ['neg', 'case', 'adj']) {
    const xs = journal.filter((a) => a.ex === rule && a.how === 'word')
    expect(new Set(xs.map((a) => a.word)).size, rule).toBe(data.words.filter((w) => w.pos === 'cell' && w.rule === rule).length)
    const byCell = new Map<string, Answer[]>()
    for (const a of xs) byCell.set(a.word, [...(byCell.get(a.word) ?? []), a])
    for (const ys of byCell.values())
      for (let i = 1; i < ys.length; i++) {
        const [now, was] = [ys[i]!.given.split('|')[0], ys[i - 1]!.given.split('|')[0]]
        if (ys[i - 1]!.ok) expect(now, ys[i]!.word).not.toBe(was)
        else expect(now, ys[i]!.word).toBe(was)
      }
  }
  // журнал проигрывается так же, как копился; перенос файлом сохраняет подачу
  const again = replay(journal)
  expect([...again.cards.keys()].sort()).toEqual([...mem.cards.keys()].sort())
  const file = new File([JSON.stringify({ format: 1, app: 'satzbau', saved: '', answers: journal })], 'x.json')
  const back = await parse(file)
  expect(back).toEqual(journal)

  expect(issues).toEqual([])
}, 600_000)

test('глаголы в базе не меняют уроки упражнений на существительные: журнал тот же, что без строк глаголов', async () => {
  await init()
  SQL ??= await initSqlJs()
  const db = base()
  // «Слова» только по существительным: глаголы во входе меняли бы очередь новых
  const nouns = [{ ...wordsEx, fits: (w) => wordsEx.fits(w) && w.pos === 'noun' } as AnyExercise, ...EXERCISES.filter((e) => e.pos === 'noun')]
  expect(db.exec("SELECT count(*) FROM words WHERE pos = 'verb'")[0]!.values[0]![0]).toBeGreaterThan(700)
  const withVerbs = simulate(open(db), nouns).journal
  db.run("DELETE FROM words WHERE pos = 'verb'")
  expect(simulate(open(db), nouns).journal).toEqual(withVerbs)
}, 600_000)

test('ученик 120 дней с другими настройками: без подач в повторах, 20 карточек в уроке, 30 новых в день', async () => {
  await init()
  SQL ??= await initSqlJs()
  const { journal, issues, days } = simulate(open(base()), EXERCISES, { perDay: 30, size: 20, vary: [], write: false, speak: false })
  expect(issues).toEqual([])
  // без подач в повторах — только основная, кнопками; у «Слов» и «Готовых фраз» вопросы переводом, на слух и по транскрипции
  // не выключаются, у «Чисел» — на слух; у «Алфавита» основная — на слух, «как читается» тоже не выключается
  const main: Record<string, How[]> = { words: ['intro', 'word', 'ru', 'listen', 'ipa'], phrasebook: ['intro', 'word', 'ru', 'listen', 'ipa'], alphabet: ['intro', 'listen', 'word'], num: ['intro', 'word', 'listen'], neg: ['intro', 'word'], case: ['intro', 'word'], det: ['intro', 'word'], time: ['intro', 'word'], sondern: ['intro', 'word'], adj: ['intro', 'word'] }
  expect(journal.every((a) => (main[a.ex] ?? ['word']).includes(a.how!))).toBe(true)
  // новых в день — до 30 (сверх — только «ещё 10 новых»), урок — до 20 карточек и бывает больше 10
  expect(Math.max(...days.map((d) => d.fresh as number))).toBe(30)
  expect(Math.max(...days.map((d) => (d.cards as number) / Math.max(1, d.lessons as number)))).toBeGreaterThan(10)
  const first = new Map<string, number>()
  // новые — только у входа: первые ответы других упражнений лимит не тратят
  for (const a of journal.filter((x) => x.ex === 'words')) first.set(a.word, Math.min(first.get(a.word) ?? Infinity, a.t))
  const perDay = new Map<string, number>()
  for (const t of first.values()) perDay.set(new Date(t).toDateString(), (perDay.get(new Date(t).toDateString()) ?? 0) + 1)
  expect(Math.max(...perDay.values())).toBeLessThanOrEqual(30 + 10)
}, 600_000)

test('смена темы: просроченные карточки прошлой темы попадают в уроки новой', async () => {
  await init()
  SQL ??= await initSqlJs()
  const data = open(base())
  const [x, y] = [...data.themes].sort((p, q) => q.words.length - p.words.length)
  const SWITCH = 40
  const { journal } = simulate(data, EXERCISES, DEFAULTS, byLevel(data, (d) => (d < SWITCH ? x : y)))
  const T = new Date(2026, 6, 1).getTime() + SWITCH * DAY
  const onlyX = new Set(x!.words.filter((id) => !y!.words.includes(id)))
  const startedX = new Set(journal.filter((a) => a.t < T && onlyX.has(a.word)).map((a) => a.word))
  const laterX = journal.filter((a) => a.t >= T && onlyX.has(a.word))
  expect(startedX.size).toBeGreaterThan(50)
  // повторы прошлой темы идут и после смены, ни одной новой карточки из неё
  expect(new Set(laterX.map((a) => a.word)).size).toBeGreaterThan(startedX.size / 2)
  const before = new Set(journal.filter((a) => a.t < T && a.ex === 'words').map((a) => a.word))
  expect(laterX.filter((a) => !before.has(a.word))).toEqual([])
}, 600_000)
