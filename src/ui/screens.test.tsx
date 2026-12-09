// Экраны по настоящей базе (сначала `npm run data`): числа «Курса» и «Прогресса», тренажёр, итог урока, раскладка рода.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { renderToStaticMarkup } from 'react-dom/server'
import initSqlJs from 'sql.js'
import { beforeAll, expect, test } from 'vitest'
import type { AnyExercise } from '../core/exercises/exercise.ts'
import { EXERCISES } from '../core/exercises/index.ts'
import { gender } from '../core/exercises/gender.ts'
import { NAME, alphabet } from '../core/exercises/alphabet.ts'
import { conj } from '../core/exercises/conj.ts'
import { type Overview, overview } from '../core/lesson.ts'
import { pool } from '../core/pool.ts'
import { prep as prepOf, upTo } from '../core/course.ts'
import { start } from '../core/run.ts'
import { DEFAULTS } from '../core/settings.ts'
import { empty, init, replay } from '../core/srs.ts'
import { FAHREN } from '../core/test-words.ts'
import { isLexeme } from '../core/types.ts'
import { type Data, open } from '../store/db.ts'
import { Board } from './answer/Board.tsx'
import { viewOf } from './exercises/index.ts'
import { Course } from './course/Course.tsx'
import { Prep } from './course/Prep.tsx'
import { Home } from './Home.tsx'
import { Progress } from './Progress.tsx'
import { Result } from './Result.tsx'

let data: Data
beforeAll(async () => {
  await init()
  const SQL = await initSqlJs()
  data = open(new SQL.Database(gunzipSync(readFileSync('build/satzbau.sqlite.gz'))))
})

const noop = () => {}

const HOME = { module: { n: 1, title: 'Привет' }, onCourse: noop, onProgress: noop, onSettings: noop, dot: false, onStart: noop, updated: null }

test('курс: новое — только из модулей 1…N и открытых упражнений; «Курс» и «Прогресс» считают с одного обзора', () => {
  const now = Date.now()
  const m1 = data.modules[0]!
  const byId = new Map(data.words.map((w) => [w.id, w]))
  const { items, opens } = upTo(data.modules, 1)
  const ws = items.map((id) => byId.get(id)!)
  const open = (ex: AnyExercise) => opens.has(ex.id)
  // начатое раньше вне курса (род) — его повторы идут; f:hallo начато в «Словах»
  const noun = data.nouns.find((w) => gender.fits(w) && !items.includes(w.id))!
  const mem = replay([
    { t: now - 3 * 86_400_000, ex: 'words', word: 'f:hallo', ok: 1, given: '' },
    { t: now - 3 * 86_400_000, ex: 'gender', word: noun.id, ok: 0, given: 'm' },
  ])
  const ov = overview(ws, data.words, EXERCISES, mem, now, DEFAULTS.perDay, undefined, open)
  expect(new Set(ov.fresh.map((c) => c.ex.id))).toEqual(new Set(['words', 'phrasebook', 'alphabet']))
  expect(ov.fresh.every((c) => items.includes(c.word.id))).toBe(true)
  expect(ov.due.map((c) => `${c.ex.id} ${c.word.id}`)).toContain(`gender ${noun.id}`)
  const course = renderToStaticMarkup(
    <Course modules={data.modules} module={m1} counts={new Map([[m1.id, ov.items]])} parts={[{ title: 'Алфавит', sub: '2 стр.', done: true }]} prep="слова и фразы со звуком: 16" read={['Немецкий — откуда он']} tests={[{ title: 'Алфавит', sub: 'как читается в слове', n: 47, score: [40, 47] }]} onPick={noop} onPrep={noop} onDialog={noop} onRead={noop} onPart={noop} onPractice={noop} onTest={noop} onDrill={noop} onProgress={noop} onSettings={noop} dot={false} />,
  )
  expect(course).toContain(`начато 1 из ${items.length}`)
  expect(course).toContain(m1.goal)
  // пять частей: подготовка, теория (части), домашка, тесты со счётом последнего прохода, дополнительно
  expect(course.match(/<div class="section">\d · [^<]+<\/div>/g)).toEqual(
    ['1 · Подготовка', '2 · Теория', '3 · Домашка', '4 · Тесты', '5 · Дополнительно'].map((x) => `<div class="section">${x}</div>`),
  )
  expect(course).toContain('<li class="done">')
  expect(course).toContain('Почитать')
  expect(course).toContain('как читается в слове: 47 вопросов по разу · последний: 40 из 47')
  // подготовка: буквы сеткой, слова и фразы списками по разделам — с транскрипцией и переводом
  const words = new Map(data.words.map((w) => [w.id, w]))
  const prep = renderToStaticMarkup(<Prep module={m1} words={words} data={data} onBack={noop} />)
  expect(prep).toContain('class="prep-abc"')
  expect(prep).toContain('[viː ɡeːt ɛs diːɐ̯]')
  expect(prep).toContain('Как дела?')
  for (const t of prepOf(m1, (id) => words.get(id)?.pos === 'letter').lists) expect(prep).toContain(t.title)
  // «Прогресс» — слова (без букв), тот же обзор
  const progress = renderToStaticMarkup(<Progress title="Модуль 1 · Привет" ov={ov} each={[]} stored onBack={noop} />)
  expect(progress).toContain(`Модуль 1 · Привет · ${ws.filter(isLexeme).length} слов`)
  const each: [AnyExercise, Overview][] = EXERCISES.map((ex) => [ex, ov])
  const home = renderToStaticMarkup(<Home {...HOME} ov={ov} size={DEFAULTS.size} each={each} off={[[conj, 'откроется в следующих модулях курса']]} />)
  expect(home).toMatch(/<button class="exr" disabled=""><span><span class="t">Спряжение в Präsens<\/span><span class="s">откроется в следующих модулях курса<\/span>/)
  expect(home).not.toContain('class="badge')
})

test('глаголы входят в числа слов; буквы, клетки и ступени чисел — только в строке упражнения', () => {
  const now = Date.now()
  const a1 = overview(pool(data.words, 'A1'), data.words, EXERCISES, empty(), now, DEFAULTS.perDay).words
  expect(a1.untouched + a1.learning).toBeGreaterThan(pool(data.nouns, 'A1').length)
  const o = overview(pool(data.words, 'A1', data.themes[0]), data.words, EXERCISES, empty(), now, DEFAULTS.perDay)
  const sum = (c: typeof a1) => c.learned + c.learning + c.untouched
  expect(sum(o.items) - sum(o.words)).toBe(data.words.filter((w) => !isLexeme(w)).length)
})

test('главная: на кнопке и в строках — только состав ближайшего урока, без долга и лимита дня', () => {
  const ov = overview(pool(data.words, 'A1'), data.words, EXERCISES, empty(), Date.now(), 30)
  for (const size of [10, 15, 20]) {
    const html = renderToStaticMarkup(<Home {...HOME} ov={ov} size={size} each={[]} off={[]} />)
    expect(html).toContain(`<span class="cta-sub">${size} новых</span>`)
    expect(html).not.toContain('к повтору')
    expect(html).not.toContain('новых сегодня')
  }
})

test('главная без звука: упражнение только на слух — строкой без кнопки и почему', () => {
  const ov = overview(pool(data.words, 'A1'), data.words, EXERCISES, empty(), Date.now(), 20)
  const alphabet = EXERCISES.find((ex) => ex.id === 'alphabet')!
  const each = EXERCISES.filter((ex) => ex !== alphabet).map((ex) => [ex, ov] as [AnyExercise, Overview])
  const html = renderToStaticMarkup(<Home {...HOME} ov={ov} size={10} each={each} off={[[alphabet, 'нужен звук']]} />)
  expect(html).toMatch(/<button class="exr" disabled=""><span><span class="t">Алфавит<\/span><span class="s">нужен звук<\/span>/)
})

test('главная: «Фразы» — только когда у клетки есть фразы из пройденных слов', () => {
  const home = (m: ReturnType<typeof empty>) => {
    const each = EXERCISES.map((ex) => [ex, overview(pool(data.words, 'A1'), data.words, [ex], m, Date.now(), 20, EXERCISES.filter((e) => e.entry))] as [AnyExercise, Overview])
    return renderToStaticMarkup(<Home {...HOME} ov={each[0]![1]} size={10} each={each} off={[]} />)
  }
  expect(home(empty())).not.toContain('Фразы')
  const t = Date.now() - 60_000
  const met = pool(data.words, 'A1').filter((w) => w.pos === 'noun' || w.pos === 'verb').slice(0, 400)
  expect(home(replay(met.map((w, i) => ({ t: t + i, ex: 'words', word: w.id, ok: 0 as const, given: '' }))))).toContain('nicht или kein')
})

test('итог урока: у ошибки спряжения — лицо и верная форма', () => {
  const c = { ex: conj, word: FAHREN, fresh: false, q: '2s' }
  const lesson = { ...start([{ how: 'word' as const, cards: [c], retry: false }]), wrong: [c] }
  const html = renderToStaticMarkup(<Result lesson={lesson} mem={empty()} now={Date.now()} onMore={noop} onHome={noop} />)
  expect(html).toContain('du fährst')
  // у «какая буква?» — название, у «какие буквы?» — звук
  const s = data.words.find((w) => w.id === 'l:s')!
  const of = (q: string) => {
    const x = { ex: alphabet, word: s, fresh: false, q }
    return renderToStaticMarkup(<Result lesson={{ ...start([{ how: 'listen', cards: [x], retry: false }]), wrong: [x] }} mem={empty()} now={Date.now()} onMore={noop} onHome={noop} />)
  }
  expect(of(NAME)).toContain('— Es')
  expect(of(NAME)).not.toContain('≈')
  expect(of(s.pos === 'letter' ? s.words[0]!.id : '')).toContain('≈ з')
})

test('раскладка рода: у каждой строки — перевод (омонимы Band, See, Leiter однозначны), он не выдаёт род', () => {
  const board = viewOf(gender).board!
  const nouns = data.nouns.filter((w) => gender.fits(w))
  for (const w of nouns) {
    expect(board.sub(w), w.id).toBeTruthy()
    expect(board.sub(w), w.id).not.toMatch(/(?<!\p{L})(der|die|das|м\.|ж\.|ср\.)(?!\p{L})/u)
  }
  const band = nouns.find((w) => w.lemma === 'Band')!
  expect(board.sub(band)).toBe(band.ru)
  // строка раскладки рисует его мелко под словом
  const html = renderToStaticMarkup(
    <Board tag={null} head={null} rows={[band.lemma]} subs={[board.sub(band)]} place={board.place} options={viewOf(gender).options(band)}
      right={() => true} done={false} keep={false} said="" onAnswer={noop} />,
  )
  expect(html).toContain(`<span class="bw">Band<small class="bsub">${band.ru}</small></span>`)
})
