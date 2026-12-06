// Диалог модуля: сцена — страница; реплика — перевод по нажатию и «послушать» голосом устройства; у сцены с записью —
// запись носителей (docs/course.md, «Диалог»). Внизу — источники сцены.
import { useEffect, useRef, useState } from 'react'
import { type Module, type Scene, tatoeba } from '../../core/course.ts'
import { record } from '../../store/audio.ts'
import { Say, Speaker } from '../answer/Say.tsx'

type Props = { module: Module; onExplain: () => void; onBack: () => void }

// запись — файлом в памяти (store/audio.ts)
function Record({ file }: { file: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    let u: string | null = null
    record(file)
      .then((b) => setUrl((u = URL.createObjectURL(b))))
      .catch(() => setUrl(null))
    return () => {
      audio.current?.pause()
      audio.current = null
      if (u) URL.revokeObjectURL(u)
    }
  }, [file])
  const play = () => {
    if (!audio.current) {
      const a = new Audio(url!)
      a.onplay = () => setOn(true)
      a.onpause = a.onended = () => setOn(false)
      audio.current = a
    }
    const a = audio.current
    if (a.paused) void a.play()
    else a.pause()
  }
  return (
    <button className="rec" disabled={!url} onClick={play}>
      <span className="rec-i" aria-hidden>
        {on ? '❚❚' : '▶'}
      </span>
      <span>
        <b>Запись носителей</b>
        <small>{url ? (on ? 'играет — нажми, чтобы остановить' : 'весь диалог') : 'загружается…'}</small>
      </span>
      <Speaker />
    </button>
  )
}

function Lines({ scene }: { scene: Scene }) {
  const [open, setOpen] = useState<Set<number>>(new Set())
  const first = scene.lines[0]?.who
  return (
    <div className="dlg">
      {scene.lines.map((l, i) => (
        <div key={i} className={`rep ${l.who === first ? '' : 'b'}`}>
          <button className="rep-t" onClick={() => setOpen(new Set(open).add(i))}>
            <span className="who">{l.who}</span>
            <span className="de">{l.de}</span>
            <span className={`tr ${open.has(i) ? '' : 'hid'}`}>{open.has(i) ? l.ru : 'перевод — нажми'}</span>
          </button>
          <Say text={l.de} />
        </div>
      ))}
    </div>
  )
}

function Sources({ scene }: { scene: Scene }) {
  const ids = scene.lines.flatMap((l) => (l.id ? [l.id] : []))
  return (
    <p className="src-line">
      {scene.refs.map((r, i) => (
        <span key={r.url}>
          {i > 0 && ' · '}
          {i === 0 ? 'диалог' : 'запись'} —{' '}
          <a href={r.url} target="_blank" rel="noreferrer">
            {r.label} ↗
          </a>{' '}
          ({r.license})
        </span>
      ))}
      {scene.refs.length > 0 && ' · перевод наш'}
      {ids.length > 0 && 'реплики и переводы — Tatoeba (CC BY 2.0 FR): '}
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ', '}
          <a href={tatoeba(id)} target="_blank" rel="noreferrer">
            {id.slice(2)}
          </a>
        </span>
      ))}
    </p>
  )
}

export function Dialog({ module, onExplain, onBack }: Props) {
  const [i, setI] = useState(0)
  const n = module.dialog.length
  // новая страница — сверху
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [i])
  const s = module.dialog[i]!
  const last = i === n - 1
  return (
    <main className="home course" key={i}>
      <header className="topbar">
        <button className="close" aria-label="Назад" onClick={() => (i > 0 ? setI(i - 1) : onBack())}>
          ‹
        </button>
        <h1>
          Диалог · {i + 1} из {n}
        </h1>
      </header>
      <div className="modhead">
        <h1>{s.title}</h1>
        {s.lead && <p>{s.lead}</p>}
      </div>
      {s.audio && <Record file={s.audio} />}
      <Lines scene={s} />
      <div className="bottom">
        <Sources scene={s} />
        <button className="primary" onClick={() => (last ? onExplain() : setI(i + 1))}>
          {last ? 'Дальше: объяснение' : `Дальше: «${module.dialog[i + 1]!.title}»`}
        </button>
      </div>
    </main>
  )
}
