// Ответ голосом (docs/app.md, «Экран ответа», AnswerVoice): поле, куда пишется сказанное (по ходу — серым), микрофон по
// центру, под ним — что с микрофоном, внизу — «ответить письмом» (та же карточка подачей письмом). После проверки как у
// письма: в поле — что сказано («Du fährst»), зелёным или зачёркнутым «ты», под ним верное «верно». Об упражнении не
// знает: что из сказанного засчитать (местоимение, артикль, фраза вокруг пропуска) — решает урок.
import { useEffect, useRef, useState } from 'react'
import { type Fail, type Mic, hears, listen, mic } from '../listen.ts'
import { Also, type Done, Right } from './AnswerInput.tsx'

const MIC = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
    <path d="M12 17.5V21" />
  </svg>
)
const KB = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10" />
  </svg>
)

// что под микрофоном: [класс, текст, подсказка мелко]
type Line = [string, string, string?]
const FAIL: Record<Fail, Line> = {
  quiet: ['bad', 'не расслышал — нажми и скажи ещё раз'],
  denied: ['bad', 'микрофон запрещён', 'разреши микрофон в настройках браузера'],
  network: ['bad', 'нет связи с распознаванием', 'распознавание речи идёт через сеть'],
  none: ['bad', 'этот браузер не распознаёт речь', 'голос работает в Safari и Chrome'],
  mic: ['bad', 'микрофон недоступен'],
}
const MIC_LINE: Record<Mic, Line> = {
  granted: ['ok', 'микрофон включён'],
  prompt: ['', 'нажми — спросим микрофон'],
  denied: FAIL.denied,
  unknown: ['', 'нажми и говори'],
}

// done — после проверки: верно ли, верное написание и что сказано (без знаков препинания)
type Props = { onSaid: (heard: string) => void; onWrite: () => void; done: (Done & { heard: string }) | null }

export function AnswerVoice({ onSaid, onWrite, done }: Props) {
  const [state, setState] = useState<Mic>('unknown')
  const [fail, setFail] = useState<Fail | null>(hears() ? null : 'none')
  const [live, setLive] = useState('')
  const [on, setOn] = useState(false)
  const stop = useRef<(() => void) | null>(null)

  useEffect(() => {
    void mic().then(setState)
    return () => stop.current?.()
  }, [])

  // нажал — слушаем до паузы; нажал ещё раз — стоп: распознаётся то, что успел сказать (конец придёт через done или fail)
  const toggle = () => {
    if (stop.current) return stop.current()
    setFail(null)
    setLive('')
    setOn(true)
    const end = () => {
      stop.current = null
      setOn(false)
    }
    stop.current = listen({
      live: setLive,
      done: (t) => {
        end()
        setState('granted')
        onSaid(t)
      },
      fail: (f) => {
        end()
        setLive('')
        setFail(f)
      },
    })
  }

  const [cls, text, hint] = on ? (['on', 'слушаю… нажми, чтобы закончить'] as Line) : fail ? FAIL[fail] : MIC_LINE[state]
  return (
    <>
      <div className="answer">
        {done ? (
          <>
            <div className={`field mono ${done.ok ? 'ok' : 'bad'}`}>
              <span className="txt">{done.heard}</span>
              {!done.ok && <span className="cap">ты</span>}
              {done.also && <span className="cap">тоже верно</span>}
            </div>
            {!done.ok && <Right text={done.heard} right={done.right} />}
            {done.also && <Also also={done.also} />}
          </>
        ) : (
          <div className={`field mono heardbox ${on ? 'speaking' : ''}`} aria-live="polite">
            {live.trim() ? <span className="txt">{live}</span> : <span className="ph">здесь будет сказанное</span>}
          </div>
        )}
      </div>
      {!done && (
        <div className="speak">
          <button className={`mic ${on ? 'on' : ''}`} type="button" aria-label={on ? 'Закончить' : 'Сказать'} onClick={toggle}>
            {MIC}
          </button>
          <div className="foot">
            <p className={`status ${cls}`}>{text}</p>
            {hint && <span className="hint">{hint}</span>}
          </div>
          {/* пока слушаем, кнопки не видно, но место за ней: микрофон не прыгает */}
          <button className="swap" type="button" style={on ? { visibility: 'hidden' } : undefined} onClick={onWrite}>
            {KB}ответить письмом
          </button>
        </div>
      )}
    </>
  )
}
