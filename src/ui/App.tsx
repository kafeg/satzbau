// Экраны и переходы. Состояние: база (только чтение), журнал и пересчитанные из него повторы.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type AnyExercise, EXERCISES } from '../core/exercises/index.ts'
import { type Card, type Overview, build, fieldOf, overview, steps } from '../core/lesson.ts'
import { pool } from '../core/pool.ts'
import { type Lesson as L, start } from '../core/run.ts'
import { type Memory, apply, empty, init, replay } from '../core/srs.ts'
import { type Answer, type How, LEVELS, type Level } from '../core/types.ts'
import { type Data, load } from '../store/db.ts'
import * as journal from '../store/journal.ts'
import { download, parse } from '../store/transfer.ts'
import { Home } from './Home.tsx'
import { Lesson } from './Lesson.tsx'
import { Loading } from './Loading.tsx'
import { TabBar } from './Nav.tsx'
import { Pick } from './Pick.tsx'
import { Probe } from './Probe.tsx'
import { save, saved, usePrefs } from './prefs.ts'
import { Progress } from './Progress.tsx'
import { Result } from './Result.tsx'
import { Settings } from './Settings.tsx'
import { useUpdate } from './update.ts'

const savedLevel = (): Level => {
  const v = saved('level')
  return LEVELS.includes(v as Level) ? (v as Level) : 'A1'
}

// only — урок одного упражнения; без него — все вперемешку
type Screen = { k: 'home' } | { k: 'pick' } | { k: 'progress' } | { k: 'settings' } | { k: 'probe' } | { k: 'lesson'; lesson: L; only?: string } | { k: 'result'; lesson: L; only?: string }

export function App() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  // сколько базы скачано при первой загрузке (экран Loading)
  const [loaded, setLoaded] = useState<{ got: number; total: number | null }>({ got: 0, total: null })
  const [level, setLevel] = useState<Level>(savedLevel)
  const [themeId, setThemeId] = useState<string>(() => saved('theme') ?? '')
  // #probe — проверка голоса (временно): так её можно открыть и ссылкой в Safari
  const [screen, setScreen] = useState<Screen>(location.hash === '#probe' ? { k: 'probe' } : { k: 'home' })
  const [answers, setAnswers] = useState<Answer[]>([])
  const [mem, setMem] = useState<Memory | null>(null)
  const [stored, setStored] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const asked = useRef(false)
  // новая версия качается в фоне и встаёт сама только на главной (ui/update.ts)
  const update = useUpdate(screen.k === 'home')
  // настройки занятия ядро получает параметрами
  const p = usePrefs()

  useEffect(() => {
    const saved = journal.all().catch(() => {
      setStored(false)
      return [] as Answer[]
    })
    Promise.all([load((got, total) => setLoaded({ got, total })), init().then(() => saved)]).then(([d, xs]) => {
      setData(d)
      setAnswers(xs)
      setMem(replay(xs))
    }, (e: unknown) => setError(String(e)))
  }, [])

  const theme = data?.themes.find((t) => t.id === themeId)
  const words = useMemo(() => (data ? pool(data.words, level, theme) : []), [data, level, theme])
  const where = useMemo(() => {
    const of = new Map(data?.themes.flatMap((t) => t.words.map((id) => [id, t.title] as const)))
    const lv = new Map(data?.words.map((w) => [w.id, w.level]))
    return (id: string) => [of.get(id), lv.get(id)].filter(Boolean).join(' · ')
  }, [data])
  // screen в зависимостях: «пора» пересчитывается при каждом возврате на главную
  const ov = useMemo(() => overview(words, EXERCISES, mem ?? empty(), Date.now(), p.perDay), [words, mem, screen, p.perDay])
  const each = useMemo(
    () => EXERCISES.map((ex) => [ex, overview(words, [ex], mem ?? empty(), Date.now(), p.perDay)] as [AnyExercise, Overview]),
    [words, mem, screen, p.perDay],
  )

  const choose = (l: Level) => {
    setLevel(l)
    save('level', l)
  }

  // подачи урока: для «во фразе» нужна фраза с пропуском по полю упражнения (docs/app.md, «Подача»)
  const can = (how: How, c: Card) => how !== 'phrase' || !!data?.cloze(c.word.id, fieldOf(c))
  const lessonOf = (cards: Card[]) => start(steps(cards, mem ?? empty(), can, Math.random, p.vary))

  const begin = (extra: number, only?: string) => {
    const cards = build(each.find(([ex]) => ex.id === only)?.[1] ?? ov, Math.random, extra, p.size)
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

  if (screen.k === 'pick')
    return (
      <Pick
        nouns={data.nouns}
        themes={data.themes}
        level={level}
        mem={mem}
        theme={theme ? themeId : ''}
        onLevel={choose}
        onPick={(id) => {
          setThemeId(id)
          save('theme', id)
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
        now={Date.now()}
        onMore={() => {
          const exs = EXERCISES.filter((ex) => !screen.only || ex.id === screen.only)
          const cards = build(overview(words, exs, mem, Date.now(), p.perDay), Math.random, 0, p.size)
          setScreen(cards.length > 0 ? { k: 'lesson', lesson: lessonOf(cards), only: screen.only } : { k: 'home' })
        }}
        onHome={() => setScreen({ k: 'home' })}
      />
    )

  const title = theme?.title ?? 'Все темы'
  const tab = screen.k === 'progress' || screen.k === 'settings' ? screen.k : 'learn'
  const tabs = <TabBar tab={tab} onTab={(t) => setScreen({ k: t === 'learn' ? 'home' : t })} />

  if (screen.k === 'probe') return <Probe onBack={() => setScreen({ k: 'settings' })} />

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
          update={{ check: update.check, onCheck: update.recheck, onApply: update.apply }}
          onExport={() => download(answers)}
          onImport={restore}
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
        each={each}
        onPick={() => setScreen({ k: 'pick' })}
        onProgress={() => setScreen({ k: 'progress' })}
        onSettings={() => setScreen({ k: 'settings' })}
        onStart={begin}
        updated={update.updated}
      />
      {tabs}
    </>
  )
}
