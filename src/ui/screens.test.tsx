// Экраны по настоящей базе (сначала `npm run data`): числа «Что учим» и главной, итог урока, раскладка рода.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { renderToStaticMarkup } from 'react-dom/server'
import initSqlJs from 'sql.js'
import { beforeAll, expect, test } from 'vitest'
import type { AnyExercise } from '../core/exercises/exercise.ts'
import { EXERCISES } from '../core/exercises/index.ts'
import { gender } from '../core/exercises/gender.ts'
import { conj } from '../core/exercises/conj.ts'
import { type Overview, overview } from '../core/lesson.ts'
import { pool } from '../core/pool.ts'
import { start } from '../core/run.ts'
import { DEFAULTS } from '../core/settings.ts'
import { empty, init, replay } from '../core/srs.ts'
import { FAHREN } from '../core/test-words.ts'
import { type Data, open } from '../store/db.ts'
import { Board } from './answer/Board.tsx'
import { VIEWS } from './exercises/index.ts'
import { Home, dayOf } from './Home.tsx'
import { Pick } from './Pick.tsx'
import { Progress } from './Progress.tsx'
import { Result } from './Result.tsx'

let data: Data
beforeAll(async () => {
  await init()
  const SQL = await initSqlJs()
  data = open(new SQL.Database(gunzipSync(readFileSync('build/satzbau.sqlite.gz'))))
})

const num = (html: string, re: RegExp) => Number(re.exec(html)?.[1])
const noop = () => {}

test('«Что учим» и «Прогресс» считают одни и те же слова, вместе с глаголами; повторы — как бейдж главной', () => {
  const now = Date.now()
  // ошибки по роду три дня назад: пять слов A1 и пять A2 — повторы на любом уровне
  const started = (['A1', 'A2'] as const).flatMap((l) => data.nouns.filter((w) => w.level === l && gender.fits(w)).slice(0, 5))
  const mem = replay(started.map((w) => ({ t: now - 3 * 86_400_000, ex: 'gender', word: w.id, ok: 0 as const, given: 'm' })))
  for (const level of ['A1', 'A2'] as const) {
    for (const theme of [undefined, data.themes[0]!]) {
      const ov = overview(pool(data.words, level, theme), data.words, EXERCISES, mem, now, DEFAULTS.perDay)
      const each: [AnyExercise, Overview][] = EXERCISES.map((ex) => [ex, ov])
      const home = renderToStaticMarkup(
        <Home level={level} theme="t" themed={!!theme} ov={ov} size={DEFAULTS.size} each={each} onPick={noop} onProgress={noop} onSettings={noop} dot={false} onStart={noop} updated={null} />,
      )
      // числа слов — на вкладке «Прогресс», с того же обзора, что главная
      const progress = renderToStaticMarkup(<Progress level={level} theme="t" ov={ov} each={each} stored onBack={noop} />)
      const onHome = ['выучено', 'в работе', 'не начато'].reduce((n, k) => n + num(progress, new RegExp(`<b>(\\d+)</b><span>${k}</span>`)), 0)
      expect(home).not.toContain('не начато')
      const pick = renderToStaticMarkup(
        <Pick words={data.words} themes={data.themes} level={level} now={now} mem={mem} perDay={DEFAULTS.perDay} theme="" onLevel={noop} onPick={noop} onBack={noop} />,
      )
      const title = theme ? theme.title : 'Все темы'
      const inPick = num(pick, new RegExp(`${title} <span class="sub">· (\\d+)</span>`))
      expect(inPick, `${level} ${title}`).toBe(onHome)
      if (!theme) expect(num(pick, new RegExp(`${level}</span><span class="s">(\\d+) `))).toBe(onHome)
      // бейдж «Все темы» — те же повторы, что у главной
      if (!theme) expect(num(home, /<span class="badge">(\d+)/)).toBe(10)
      if (!theme) expect(num(pick, /Все темы <span class="sub">· \d+<\/span><\/span><span class="badge[^"]*">(\d+)/)).toBe(num(home, /<span class="badge">(\d+)/))
    }
  }
  // глаголы входят: слов больше, чем существительных
  const a1 = overview(pool(data.words, 'A1'), data.words, EXERCISES, mem, now, DEFAULTS.perDay).words
  expect(a1.untouched + a1.learning).toBeGreaterThan(pool(data.nouns, 'A1').length)
})

test('главная: в кнопке — состав ближайшего урока, итог за день — строками ниже', () => {
  const ov = overview(pool(data.words, 'A1'), data.words, EXERCISES, empty(), Date.now(), 30)
  for (const size of [10, 15, 20]) {
    const html = renderToStaticMarkup(<Home level="A1" theme="t" themed={false} ov={ov} size={size} each={[]} onPick={noop} onProgress={noop} onSettings={noop} dot={false} onStart={noop} updated={null} />)
    expect(html).toContain(`урок: ${size} новых`)
    expect(html).toContain('<span class="cta-day">к повтору 0</span><span class="cta-day">новых сегодня ещё 30</span>')
  }
  // повторов больше урока — сколько уроков они займут
  expect(dayOf(8, 8, 20)).toEqual(['к повтору 8', 'новых сегодня ещё 20'])
  expect(dayOf(355, 12, 30)).toEqual(['повторы ≈ 30 уроков', 'новых сегодня ещё 30'])
  expect(dayOf(20, 10, 0)).toEqual(['повторы ≈ 2 урока', 'новых сегодня ещё 0'])
})

test('итог урока: у ошибки спряжения — лицо и верная форма', () => {
  const c = { ex: conj, word: FAHREN, fresh: false, q: '2s' }
  const lesson = { ...start([{ how: 'word' as const, cards: [c], retry: false }]), wrong: [c] }
  const html = renderToStaticMarkup(<Result lesson={lesson} mem={empty()} now={Date.now()} onMore={noop} onHome={noop} />)
  expect(html).toContain('du fährst')
})

test('раскладка рода: у каждой строки — перевод (омонимы Band, See, Leiter однозначны), он не выдаёт род', () => {
  const board = VIEWS.gender!.board!
  const nouns = data.nouns.filter((w) => gender.fits(w))
  for (const w of nouns) {
    expect(board.sub(w), w.id).toBeTruthy()
    expect(board.sub(w), w.id).not.toMatch(/(?<!\p{L})(der|die|das|м\.|ж\.|ср\.)(?!\p{L})/u)
  }
  const band = nouns.find((w) => w.lemma === 'Band')!
  expect(board.sub(band)).toBe(band.ru)
  // строка раскладки рисует его мелко под словом
  const html = renderToStaticMarkup(
    <Board tag={null} head={null} rows={[band.lemma]} subs={[board.sub(band)]} place={board.place} options={VIEWS.gender!.options(band)}
      right={() => true} done={false} keep={false} said="" onAnswer={noop} />,
  )
  expect(html).toContain(`<span class="bw">Band<small class="bsub">${band.ru}</small></span>`)
})
