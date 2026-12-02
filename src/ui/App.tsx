// Экраны и переходы. Состояние: база (только чтение), журнал и пересчитанные из него повторы.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnyExercise } from '../core/exercises/exercise.ts'
import { EXERCISES } from '../core/exercises/index.ts'
import { type Card, type Overview, build, fieldOf, overview, steps, varyOf } from '../core/lesson.ts'
import { pool } from '../core/pool.ts'
import { type Lesson as L, start } from '../core/run.ts'
import { type Memory, apply, empty, init, replay } from '../core/srs.ts'
import { type Answer, type How, askOf } from '../core/types.ts'
import { type Data, load } from '../store/db.ts'
import * as journal from '../store/journal.ts'
import { first } from '../store/offline.ts'
import { download, parse } from '../store/transfer.ts'
import { Home } from './Home.tsx'
import { Lesson } from './Lesson.tsx'
import { Loading } from './Loading.tsx'
import { TabBar } from './Nav.tsx'
import { Pick } from './Pick.tsx'
import { Probe } from './Probe.tsx'
import { prefs, setPref, usePrefs } from './prefs.ts'
import { Progress } from './Progress.tsx'
import { Result } from './Result.tsx'
import { Settings } from './Settings.tsx'
import { useGerman } from './speech.ts'
import { due, useUpdate } from './update.ts'

// упражнение, у которого все вопросы на слух (кроме знакомства), без звука не идёт: ни новых, ни повторов
const heardOnly = (ex: AnyExercise) => ex.hows.every((h) => askOf(h) === 'intro' || askOf(h) === 'listen')

// only — урок одного упражнения; без него — все вперемешку
type Screen = { k: 'home' } | { k: 'pick' } | { k: 'progress' } | { k: 'settings' } | { k: 'probe' } | { k: 'lesson'; lesson: L; only?: string } | { k: 'result'; lesson: L; only?: string }

export function App() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  // сколько базы скачано при первой загрузке (экран Loading)
  const [loaded, setLoaded] = useState<{ got: number; total: number | null }>({ got: 0, total: null })
  // #probe — проверка голоса (временно): так её можно открыть и ссылкой в Safari
  // at — когда открыт экран: «сейчас» для «пора повторить», пересчитывается при каждом переходе (рендер часы не трогает)
  const [{ screen, at }, setView] = useState<{ screen: Screen; at: number }>(() => ({ screen: location.hash === '#probe' ? { k: 'probe' } : { k: 'home' }, at: Date.now() }))
  const setScreen = useCallback((s: Screen) => setView({ screen: s, at: Date.now() }), [])
  const [answers, setAnswers] = useState<Answer[]>([])
  const [mem, setMem] = useState<Memory | null>(null)
  const [stored, setStored] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const asked = useRef(false)
  // обновление: проверка и установка по кнопке (ui/update.ts); состояние одно — для бейджа и «О приложении»
  const update = useUpdate(screen.k === 'home')
  const fresh = update.state.k === 'ready'
  // настройки — одна точка правды (ui/prefs.ts); ядро получает их параметрами
  const p = usePrefs()
  const { level, topic } = p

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

  const theme = data?.themes.find((t) => t.id === topic)
  const words = useMemo(() => (data ? pool(data.words, level, theme) : []), [data, level, theme])
  const where = useMemo(() => {
    const of = new Map(data?.themes.flatMap((t) => t.words.map((id) => [id, t.title] as const)))
    const lv = new Map(data?.words.map((w) => [w.id, w.pos === 'letter' ? 'Алфавит' : w.pos === 'cell' ? 'Фразы' : w.level]))
    return (id: string) => [of.get(id), lv.get(id)].filter(Boolean).join(' · ')
  }, [data])
  const all = useMemo(() => data?.words ?? [], [data])
  // звук: немецкий голос и включённое «послушать»; без него упражнения только на слух выключены (почему — на главной)
  const german = useGerman()
  const heard = german && p.say
  const mute = heard ? null : german ? 'нужен звук: включи «послушать» в настройках' : 'нужен немецкий голос, а на устройстве его нет'
  const exs = useMemo(() => EXERCISES.filter((ex) => heard || !heardOnly(ex)), [heard])
  const gate = useMemo(() => exs.filter((e) => e.entry), [exs])
  const ov = useMemo(() => overview(words, all, exs, mem ?? empty(), at, p.perDay), [words, all, exs, mem, at, p.perDay])
  // урок одного упражнения: вход — тот же, что у всех вместе
  const each = useMemo(
    () => exs.map((ex) => [ex, overview(words, all, [ex], mem ?? empty(), at, p.perDay, gate)] as [AnyExercise, Overview]),
    [words, all, exs, gate, mem, at, p.perDay],
  )

  // подачи урока (docs/app.md, «Подача»): для «во фразе» нужна фраза с пропуском по полю упражнения, на слух — звук
  const can = (how: How, c: Card) => (askOf(how) === 'phrase' ? !!data?.cloze(c.word.id, fieldOf(c)) : askOf(how) === 'listen' ? heard : true)
  const lessonOf = (cards: Card[]) => start(steps(cards, mem ?? empty(), can, varyOf(p), Math.random))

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

  if (screen.k === 'pick')
    return (
      <Pick
        words={data.words}
        themes={data.themes}
        level={level}
        now={at}
        mem={mem}
        perDay={p.perDay}
        theme={theme ? topic : ''}
        onLevel={(l) => setPref('level', l)}
        onPick={(id) => {
          setPref('topic', id)
          setScreen({ k: 'home' })
        }}
        onBack={() => setScreen({ k: 'home' })}
      />
    )

  if (screen.k === 'lesson')
    return (
      <Lesson
        key={screen.lesson.steps.flatMap((s) => s.cards.map((c) => `${c.ex.id} ${c.word.id}`)).join()}
        data={data}
        lesson={screen.lesson}
        where={where}
        onRecord={record}
        onDone={(l) => setScreen({ k: 'result', lesson: l, only: screen.only })}
        onClose={() => setScreen({ k: 'home' })}
      />
    )

  if (screen.k === 'result')
    return (
      <Result
        lesson={screen.lesson}
        mem={mem}
        now={at}
        onMore={() => {
          const mine = exs.filter((ex) => !screen.only || ex.id === screen.only)
          const cards = build(overview(words, all, mine, mem, Date.now(), p.perDay, gate), p.size, Math.random)
          setScreen(cards.length > 0 ? { k: 'lesson', lesson: lessonOf(cards), only: screen.only } : { k: 'home' })
        }}
        onHome={() => setScreen({ k: 'home' })}
      />
    )

  const title = theme?.title ?? 'Все темы'
  const tab = screen.k === 'progress' || screen.k === 'settings' ? screen.k : 'learn'
  const tabs = <TabBar tab={tab} dot={fresh} onTab={(t) => setScreen({ k: t === 'learn' ? 'home' : t })} />

  if (screen.k === 'probe') return <Probe letters={all.filter((w) => w.pos === 'letter')} onBack={() => setScreen({ k: 'settings' })} />

  if (screen.k === 'progress')
    return (
      <>
        <Progress level={level} theme={title} ov={ov} each={each} stored={stored} onBack={() => setScreen({ k: 'home' })} />
        {tabs}
      </>
    )

  if (screen.k === 'settings')
    return (
      <>
        <Settings
          attribution={data.meta.attribution ?? ''}
          answers={answers.length}
          stored={stored}
          notice={notice}
          update={update.state}
          onCheck={update.check}
          onUpdate={update.apply}
          onExport={() => download(answers)}
          onImport={(f) => void restore(f)}
          onReset={() => void reset()}
          onProbe={() => setScreen({ k: 'probe' })}
          onBack={() => setScreen({ k: 'home' })}
        />
        {tabs}
      </>
    )

  return (
    <>
      <Home
        level={level}
        theme={title}
        themed={!!theme}
        ov={ov}
        size={p.size}
        each={each}
        off={mute ? EXERCISES.filter(heardOnly) : []}
        why={mute}
        onPick={() => setScreen({ k: 'pick' })}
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
