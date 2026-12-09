// Экраны и переходы. Состояние: база (только чтение), журнал и пересчитанные из него повторы.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnyExercise } from '../core/exercises/exercise.ts'
import { EXERCISES } from '../core/exercises/index.ts'
import { TESTS, type Test, current, opener, parts, reading, sectionOf, upTo } from '../core/course.ts'
import { type Card, type Counts, type Overview, build, checkup, exam, fieldOf, overview, practice, steps, varyOf, whole } from '../core/lesson.ts'
import { type Lesson as L, asked as questionsOf, firstTry, start } from '../core/run.ts'
import { type Memory, apply, empty, init, replay } from '../core/srs.ts'
import { type Answer, type How, type Lexeme, type Word, askOf, ipaOf, isLexeme } from '../core/types.ts'
import { type Data, load } from '../store/db.ts'
import * as journal from '../store/journal.ts'
import { first } from '../store/offline.ts'
import { download, parse } from '../store/transfer.ts'
import { Course } from './course/Course.tsx'
import { Dialog } from './course/Dialog.tsx'
import { Prep } from './course/Prep.tsx'
import { Explain } from './course/Explain.tsx'
import { Home } from './Home.tsx'
import { Lesson } from './Lesson.tsx'
import { Loading } from './Loading.tsx'
import { TabBar } from './Nav.tsx'
import { prefs, setPref, usePrefs } from './prefs.ts'
import { Progress } from './Progress.tsx'
import { Result } from './Result.tsx'
import { Settings } from './Settings.tsx'
import { useGerman } from './speech.ts'
import { due, useUpdate } from './update.ts'

// упражнение, у которого все вопросы на слух (кроме знакомства), без звука не идёт: ни новых, ни повторов
// подпись элемента под вопросом вместо уровня: у букв, клеток правила, ступеней чисел и готовых фраз уровня для ученика нет
const KIND: Record<Exclude<Word['pos'], Lexeme['pos']>, string> = { letter: 'Алфавит', cell: 'Фразы', num: 'Числа', phrase: 'Готовые фразы' }
const heardOnly = (ex: AnyExercise) => ex.hows.every((h) => askOf(h) === 'intro' || askOf(h) === 'listen')

// home — «Тренажёр»; only — урок одного упражнения; без него — все вперемешку
// course — урок курса (часть, домашка, тест): после него — к модулю; test — id теста модуля, его счёт запоминается
type From = { only?: string; course?: 'part' | 'practice' | 'test'; test?: string }
type Screen = { k: 'course' } | { k: 'prep' } | { k: 'dialog' } | { k: 'explain'; part: number } | { k: 'read' } | { k: 'home' } | { k: 'progress' } | { k: 'settings' } | ({ k: 'lesson'; lesson: L } & From) | ({ k: 'result'; lesson: L } & From)

export function App() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  // сколько базы скачано при первой загрузке (экран Loading)
  const [loaded, setLoaded] = useState<{ got: number; total: number | null }>({ got: 0, total: null })
  // at — когда открыт экран: «сейчас» для «пора повторить», пересчитывается при каждом переходе (рендер часы не трогает)
  const [{ screen, at }, setView] = useState<{ screen: Screen; at: number }>(() => ({ screen: { k: 'course' }, at: Date.now() }))
  const setScreen = useCallback((s: Screen) => setView({ screen: s, at: Date.now() }), [])
  const [answers, setAnswers] = useState<Answer[]>([])
  const [mem, setMem] = useState<Memory | null>(null)
  const [stored, setStored] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const asked = useRef(false)
  // обновление: проверка и установка по кнопке (ui/update.ts); состояние одно — для бейджа и «О приложении»
  const update = useUpdate(screen.k === 'home' || screen.k === 'course')
  const fresh = update.state.k === 'ready'
  // настройки — одна точка правды (ui/prefs.ts); ядро получает их параметрами
  const p = usePrefs()

  useEffect(() => {
    const saved = journal.all().catch(() => {
      setStored(false)
      return [] as Answer[]
    })
    const progress = (got: number, total: number | null) => setLoaded({ got, total })
    // первое открытие ставит версию на устройство (офлайн), потом база — уже из неё
    // после неудачной первой установки — не чаще раза в сутки: она стоит ~10 МБ (docs/app.md, «Обновление»)
    const db = first(progress, due(true, prefs().failed, Date.now()))
      .then((r) => r === 'failed' && setPref('failed', Date.now()))
      .then(() => load(progress))
    Promise.all([db, init().then(() => saved)]).then(([d, xs]) => {
      // упражнениям, у которых варианты — другие слова базы
      for (const ex of EXERCISES) ex.use?.(d.words, d.themes)
      setData(d)
      setAnswers(xs)
      setMem(replay(xs))
    }, (e: unknown) => setError(String(e)))
  }, [])

  // курс (docs/course.md): тренажёр гоняет модули 1…N — новое только из них, упражнения — открытые ими
  const mods = useMemo(() => data?.modules ?? [], [data])
  const mod = current(mods, p.module)
  const opened = useMemo(() => upTo(mods, mod?.n ?? 0), [mods, mod])
  const byId = useMemo(() => new Map(data?.words.map((w) => [w.id, w])), [data])
  const words = useMemo(() => opened.items.flatMap((id) => byId.get(id) ?? []), [opened, byId])
  const isOpen = useCallback((ex: AnyExercise) => opened.opens.has(ex.id), [opened])
  // подпись под вопросом: модуль элемента; у начатого раньше вне курса — тема и уровень
  const where = useMemo(() => {
    const mo = new Map(mods.flatMap((m) => m.items.map((id) => [id, `Модуль ${m.n} · ${m.title}`] as const)))
    const of = new Map(data?.themes.flatMap((t) => t.words.map((id) => [id, t.title] as const)))
    const lv = new Map(data?.words.map((w) => [w.id, isLexeme(w) ? w.level : KIND[w.pos]]))
    return (id: string) => mo.get(id) ?? [of.get(id), lv.get(id)].filter(Boolean).join(' · ')
  }, [data, mods])
  const all = useMemo(() => data?.words ?? [], [data])
  // звук: немецкий голос и включённое «послушать»; без него упражнения только на слух выключены (почему — на главной)
  const german = useGerman()
  const heard = german && p.say
  const mute = heard ? null : german ? 'нужен звук: включи «послушать» в настройках' : 'нужен немецкий голос, а на устройстве его нет'
  const exs = useMemo(() => EXERCISES.filter((ex) => heard || !heardOnly(ex)), [heard])
  const gate = useMemo(() => exs.filter((e) => e.entry), [exs])
  const ov = useMemo(() => overview(words, all, exs, mem ?? empty(), at, p.perDay, gate, isOpen), [words, all, exs, mem, at, p.perDay, gate, isOpen])
  // урок одного упражнения: вход — тот же, что у всех вместе
  const each = useMemo(
    () => exs.map((ex) => [ex, overview(words, all, [ex], mem ?? empty(), at, p.perDay, gate, isOpen)] as [AnyExercise, Overview]),
    [words, all, exs, gate, mem, at, p.perDay, isOpen],
  )
  // закрытые курсом упражнения, которых ученик ещё не начинал, и выключенные без звука — строкой без кнопки
  const tried = useMemo(() => new Set(answers.map((a) => a.ex)), [answers])
  const off = useMemo(() => {
    const muted = mute ? EXERCISES.filter(heardOnly).map((ex) => [ex, mute] as [AnyExercise, string]) : []
    const closed = exs.filter((ex) => !isOpen(ex) && !tried.has(ex.id)).map((ex): [AnyExercise, string] => {
      const by = opener(mods, ex.id)
      return [ex, by ? `откроется в модуле ${by.n} «${by.title}»` : 'откроется в следующих модулях курса']
    })
    return [...muted, ...closed]
  }, [mute, exs, isOpen, tried, mods])
  // числа модулей на вкладке «Курс»: элементы модуля по открытым упражнениям
  const counts = useMemo(() => {
    const out = new Map<string, Counts>()
    for (const m of mods) {
      const ws = m.items.flatMap((id) => byId.get(id) ?? [])
      out.set(m.id, overview(ws, ws, exs, mem ?? empty(), at, p.perDay, gate, isOpen).items)
    }
    return out
  }, [mods, byId, exs, mem, at, p.perDay, gate, isOpen])
  // подпись подготовки: слова и фразы, буквы и сочетания модуля
  const prepSub = useMemo(() => {
    const ws = (mod?.items ?? []).flatMap((id) => byId.get(id) ?? [])
    const abc = ws.filter((w) => w.pos === 'letter').length
    const rest = ws.length - abc
    return [rest > 0 && `слова и фразы со звуком: ${rest}`, abc > 0 && `алфавит сеткой: ${abc}`].filter(Boolean).join(' · ')
  }, [mod, byId])
  const why = useCallback((id: string) => sectionOf(mods, id), [mods])
  // части выбранного модуля (docs/course.md, «Модуль»): занятие — все элементы части, без лимита дня
  const ps = useMemo(() => (mod ? parts(mod) : []), [mod])
  const partRows = useMemo(
    () =>
      ps.map((pt) => {
        const ws = pt.items.flatMap((id) => byId.get(id) ?? [])
        const c = overview(ws, ws, exs, mem ?? empty(), at, ws.length, gate, isOpen).items
        const n = c.learned + c.learning + c.untouched
        const shown = ws.slice(0, 8).map((w) => w.lemma).join(', ') + (ws.length > 8 ? ' …' : '')
        const pages = `${pt.sections.length} стр.`
        return {
          title: pt.sections.map((s) => s.title).join(' · '),
          sub: n === 0 ? pages : `${pages} · занятие: ${shown} · начато ${n - c.untouched} из ${n}`,
          done: n > 0 && c.untouched === 0,
        }
      }),
    [ps, byId, exs, mem, at, gate, isOpen],
  )

  // подачи урока (docs/app.md, «Подача»): для «во фразе» нужна фраза с пропуском по полю упражнения, на слух — звук
  const can = (how: How, c: Card) => (askOf(how) === 'phrase' ? !!data?.cloze(c.word.id, fieldOf(c)) : askOf(how) === 'listen' ? heard : askOf(how) === 'ipa' ? !!ipaOf(c.word) : true)
  const lessonOf = (cards: Card[]) => start(steps(cards, mem ?? empty(), can, varyOf(p), Math.random))

  const modWords = () => (mod?.items ?? []).flatMap((id) => byId.get(id) ?? [])
  const go = (lesson: L | null, course: From['course']) => setScreen(lesson ? { k: 'lesson', lesson, course } : { k: 'course' })
  const beginPart = (i: number) => {
    const ws = ps[i]!.items.flatMap((id) => byId.get(id) ?? [])
    const cards = whole(overview(ws, ws, exs, mem ?? empty(), Date.now(), ws.length, gate, isOpen))
    go(cards.length > 0 ? lessonOf(cards) : null, 'part')
  }
  const beginPractice = () => {
    const cards = practice(modWords(), exs, mem ?? empty(), isOpen, Math.random)
    go(cards.length > 0 ? lessonOf(cards) : null, 'practice')
  }
  // тесты модуля (docs/course.md, «Тесты»): только те, где у модуля есть элементы
  const tests = useMemo(
    () =>
      TESTS.map((t) => ({ t, cards: exam(mod ? mod.items.flatMap((id) => byId.get(id) ?? []) : [], exs.filter((e) => t.exs.includes(e.id)), isOpen) })).filter(
        (x) => x.cards.length > 0,
      ),
    [mod, byId, exs, isOpen],
  )
  const scoreKey = (t: string) => `${mod?.id}:${t}`
  const beginTest = (t: Test, cards: Card[]) => {
    if (cards.length > 0) setScreen({ k: 'lesson', lesson: start(checkup(cards, can, Math.random, t.how)), course: 'test', test: t.id })
  }

  const begin = (extra: number, only?: string) => {
    const cards = build(each.find(([ex]) => ex.id === only)?.[1] ?? ov, p.size, Math.random, extra)
    if (cards.length > 0) setScreen({ k: 'lesson', lesson: lessonOf(cards), only })
  }

  const record = useCallback(
    (a: Answer) => {
      setAnswers((xs) => [...xs, a])
      setMem((m) => apply(m ?? empty(), a))
      if (!stored) return
      journal.add(a).catch(() => setStored(false))
      if (!asked.current) {
        asked.current = true
        void journal.persist()
      }
    },
    [stored],
  )

  const restore = async (f: File) => {
    try {
      const xs = await parse(f)
      if (!window.confirm(`Заменить прогресс на этом устройстве прогрессом из файла (${xs.length} ответов)?`)) return
      if (stored) await journal.replace(xs)
      setAnswers(xs)
      setMem(replay(xs))
      setNotice(`Загружено ответов: ${xs.length}`)
    } catch (e) {
      setNotice(`Не загрузилось: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const reset = async () => {
    try {
      if (stored) await journal.replace([])
      setAnswers([])
      setMem(replay([]))
      setNotice('Прогресс сброшен')
    } catch (e) {
      setNotice(`Не сбросилось: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  if (error) return <main className="home"><h1>der Satzbau</h1><p className="sub">Не удалось открыть базу: {error}</p></main>
  if (!data || !mem) return <Loading got={loaded.got} total={loaded.total} />
  if (update.state.k === 'installing')
    return (
      <Loading
        got={update.state.got}
        total={update.state.total}
        what="Обновляю"
        note="Прогресс не трогается — он хранится отдельно."
        onCancel={update.cancel}
      />
    )

  if (screen.k === 'lesson')
    return (
      <Lesson
        key={screen.lesson.steps.flatMap((s) => s.cards.map((c) => `${c.ex.id} ${c.word.id}`)).join()}
        data={data}
        lesson={screen.lesson}
        where={where}
        why={why}
        onRecord={record}
        onDone={(l) => {
          if (screen.test) setPref('scores', { ...p.scores, [scoreKey(screen.test)]: [firstTry(l), questionsOf(l).length] })
          setScreen({ k: 'result', lesson: l, only: screen.only, course: screen.course })
        }}
        onClose={() => setScreen({ k: screen.course ? 'course' : 'home' })}
      />
    )

  if (screen.k === 'result')
    return (
      <Result
        lesson={screen.lesson}
        mem={mem}
        now={at}
        onMore={screen.course ? undefined : () => {
          const mine = exs.filter((ex) => !screen.only || ex.id === screen.only)
          const cards = build(overview(words, all, mine, mem, Date.now(), p.perDay, gate, isOpen), p.size, Math.random)
          setScreen(cards.length > 0 ? { k: 'lesson', lesson: lessonOf(cards), only: screen.only } : { k: 'home' })
        }}
        onHome={() => setScreen({ k: screen.course ? 'course' : 'home' })}
      />
    )

  if (!mod) return <main className="home"><h1>der Satzbau</h1><p className="sub">В базе нет курса</p></main>
  const title = mod.n === 1 ? `Модуль 1 · ${mod.title}` : `Модули 1–${mod.n}`
  const tab = screen.k === 'progress' || screen.k === 'settings' ? screen.k : screen.k === 'home' ? 'learn' : 'course'
  const tabs = <TabBar tab={tab} dot={fresh} onTab={(t) => setScreen({ k: t === 'learn' ? 'home' : t })} />
  const toCourse = () => setScreen({ k: 'course' })

  if (screen.k === 'prep' && data) return <Prep module={mod} words={byId} data={data} onBack={toCourse} />
  if (screen.k === 'dialog') return <Dialog module={mod} onBack={toCourse} />
  if (screen.k === 'explain') {
    const i = screen.part
    const first = ps.slice(0, i).reduce((n, pt) => n + pt.sections.length, 0)
    return <Explain key={i} part={ps[i]!} title={`Часть ${i + 1}`} first={first} words={byId} onStart={() => (ps[i]!.items.length > 0 ? beginPart(i) : toCourse())} onBack={toCourse} />
  }
  if (screen.k === 'read') {
    const r = reading(mod)
    return <Explain part={r} title="Почитать" first={mod.sections.length - r.sections.length} words={byId} onStart={toCourse} onBack={toCourse} />
  }
  if (screen.k === 'course')
    return (
      <>
        <Course
          modules={mods}
          module={mod}
          counts={counts}
          parts={partRows}
          prep={prepSub}
          read={mod ? reading(mod).sections.map((s) => s.title) : []}
          tests={tests.map(({ t, cards }) => ({ title: t.title, sub: t.sub, n: cards.length, score: p.scores[scoreKey(t.id)] }))}
          onPick={(n) => setPref('module', n)}
          onPrep={() => setScreen({ k: 'prep' })}
          onDialog={() => setScreen({ k: 'dialog' })}
          onRead={() => setScreen({ k: 'read' })}
          onPart={(part) => setScreen({ k: 'explain', part })}
          onPractice={beginPractice}
          onTest={(i) => beginTest(tests[i]!.t, tests[i]!.cards)}
          onDrill={() => setScreen({ k: 'home' })}
          onProgress={() => setScreen({ k: 'progress' })}
          onSettings={() => setScreen({ k: 'settings' })}
          dot={fresh}
        />
        {tabs}
      </>
    )

  if (screen.k === 'progress')
    return (
      <>
        <Progress title={title} ov={ov} each={each} stored={stored} onBack={() => setScreen({ k: 'home' })} />
        {tabs}
      </>
    )

  if (screen.k === 'settings')
    return (
      <>
        <Settings
          attribution={data.meta.attribution ?? ''}
          audio={data.meta.audio ?? ''}
          answers={answers.length}
          stored={stored}
          notice={notice}
          update={update.state}
          onCheck={update.check}
          onUpdate={update.apply}
          onExport={() => download(answers)}
          onImport={(f) => void restore(f)}
          onReset={() => void reset()}
          onBack={() => setScreen({ k: 'home' })}
        />
        {tabs}
      </>
    )

  return (
    <>
      <Home
        module={mod}
        ov={ov}
        size={p.size}
        each={each}
        off={off}
        onCourse={() => setScreen({ k: 'course' })}
        onProgress={() => setScreen({ k: 'progress' })}
        onSettings={() => setScreen({ k: 'settings' })}
        dot={fresh}
        onStart={begin}
        updated={update.updated}
      />
      {tabs}
    </>
  )
}
