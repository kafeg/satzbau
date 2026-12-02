// Проверка голоса на устройстве (временно, docs/app.md, «Проверка голоса»): работает ли распознавание речи
// и немецкая озвучка в этом браузере и в PWA с иконки. Ничего не пишет в журнал и никуда не отправляет сам —
// распознавание браузера может уходить на серверы Apple или Google.
import { useEffect, useRef, useState } from 'react'
import type { Letter } from '../core/types.ts'
import { current, onVoices, say as speak, speaks, voices as german } from './speech.ts'

type Rec = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  processLocally?: boolean
  start(): void
  stop(): void
  abort?(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string; message?: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

// нестандартные поля: распознавание (Chrome, Safari — с префиксом), PWA с иконки на iOS, аудиосессия Safari
const win = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }
const nav = navigator as unknown as { standalone?: boolean; audioSession?: { type: string } }
const SR = win.SpeechRecognition ?? win.webkitSpeechRecognition
const standalone = matchMedia('(display-mode: standalone)').matches || nav.standalone === true

// letters — буквы алфавита: их названия голос говорит по строчной букве, проверить на слух (docs/ex-alphabet.md)
export function Probe({ letters, onBack }: { letters: Letter[]; onBack: () => void }) {
  const [log, setLog] = useState<string[]>([])
  const [heard, setHeard] = useState('')
  const [local, setLocal] = useState(false)
  // как запускать: same — один объект; fresh — новый, прежний остановлен; continuous — одна сессия без перезапуска;
  // mic — микрофон открыт заранее (getUserMedia) и держится, объект новый;
  // cue — сначала короткая озвучка, через 0,4 с после её конца — новый объект; stop/abort не вызываем
  // (рецепт из WebKit bug 321436, комментарии 8–9: iOS 27, у двух людей работает)
  const [mode, setMode] = useState<'same' | 'fresh' | 'continuous' | 'mic' | 'cue'>('mic')
  const running = useRef(false)
  const stream = useRef<MediaStream | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voice, setVoice] = useState('')
  // Safari 16.4+: navigator.audioSession — с type 'playback' звук может играть и в беззвучном режиме
  const session = nav.audioSession
  const [playback, setPlayback] = useState(session?.type === 'playback')
  const rec = useRef<Rec | null>(null)
  const add = (s: string) => setLog((xs) => [`${new Date().toLocaleTimeString()} ${s}`, ...xs].slice(0, 30))

  useEffect(() => {
    const load = () => {
      const de = german()
      setVoices(de)
      // для сравнения можно выбрать любой; сначала — тот, что звучит в уроках (настройка «Голос»)
      setVoice((x) => x || current()?.name || de[0]?.name || '')
    }
    load()
    return onVoices(load)
  }, [])
  const chosen = () => voices.find((x) => x.name === voice)

  // короткая озвучка перед распознаванием; true — договорила
  const cue = () =>
    new Promise<boolean>((done) => {
      if (!speaks) return done(false)
      speak('Bitte sprechen.', {
        voice: chosen(),
        onend: () => setTimeout(() => done(true), 400),
        onerror: (e) => {
          add(`озвучка: ${e.error}`)
          done(false)
        },
      })
    })

  // WebKit в PWA: второй запуск распознавания часто не получает микрофон — четыре способа для сравнения
  const listen = async () => {
    if (!SR) return
    try {
      if (mode === 'continuous' && running.current) return add('уже слушаю — говори, «Стоп» — закончить')
      if (mode === 'mic' && !stream.current) {
        stream.current = await navigator.mediaDevices.getUserMedia({ audio: true })
        add('микрофон открыт заранее')
      }
      if (mode === 'cue' && !(await cue())) return
      const prev = rec.current
      const reuse = mode === 'same' && prev
      if (!reuse && prev && mode !== 'cue') prev.abort?.()
      const r = reuse ? prev : new SR()
      r.lang = 'de-DE'
      r.interimResults = true
      r.maxAlternatives = 3
      r.continuous = mode === 'continuous'
      if (local) r.processLocally = true
      r.onstart = () => {
        running.current = true
        add(`слушаю… (${mode}, ${reuse ? 'тот же объект' : 'новый объект'})`)
      }
      r.onresult = (e) => {
        const res = e.results[e.results.length - 1]
        if (!res) return
        const alts = Array.from(res).map((a) => `${a.transcript} (${Math.round(a.confidence * 100)}%)`)
        setHeard(alts.join(' · '))
        if (res.isFinal) add(`распознано: ${alts.join(' · ')}`)
      }
      r.onerror = (e) => add(`ошибка: ${e.error}${e.message ? ` — ${e.message}` : ''}`)
      r.onend = () => {
        running.current = false
        add('конец')
      }
      r.start()
      rec.current = r
    } catch (e) {
      add(`не запустилось: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`)
    }
  }

  const togglePlayback = (on: boolean) => {
    if (!session) return
    try {
      session.type = on ? 'playback' : 'auto'
      setPlayback(on)
      add(`аудиосессия: ${session.type}`)
    } catch (e) {
      add(`аудиосессия: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const say = (text: string) => {
    const v = chosen()
    add(`озвучка: голос ${v ? `${v.name} (${v.localService ? 'на устройстве' : 'через сеть'})` : 'по умолчанию для de-DE'}`)
    speak(text, {
      voice: v,
      onstart: () => add('озвучка: началась'),
      onend: () => add(`сказано: ${text}`),
      onerror: (e) => add(`озвучка: ошибка ${e.error}`),
    })
  }

  return (
    <main className="home probe">
      <header className="topbar">
        <button className="close" aria-label="Назад" onClick={onBack}>
          ‹
        </button>
        <h1>Проверка голоса</h1>
      </header>

      <div>
        <div className="section">Это устройство</div>
        <p className="mini-line">
          {standalone ? 'приложение с иконки (PWA)' : 'вкладка браузера'} · {navigator.onLine ? 'сеть есть' : 'без сети'}
        </p>
        <p className="mini-line">{navigator.userAgent}</p>
      </div>

      <div>
        <div className="section">Распознавание речи</div>
        <p className="mini-line">{SR ? 'есть в браузере' : 'в этом браузере нет'}</p>
        {SR && (
          <>
            <label className="mini-line">
              <input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} /> только на устройстве (processLocally)
            </label>
            <p className="mini-line">способ выбирай до первого нажатия, после запуска приложения: переключение посреди не работает</p>
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="same">один объект на все попытки</option>
              <option value="fresh">новый объект, прежний остановлен</option>
              <option value="continuous">одна сессия без перезапуска</option>
              <option value="mic">микрофон открыт заранее</option>
              <option value="cue">сначала озвучка «Bitte sprechen», потом слушать</option>
            </select>
            <div className="btnrow">
              <button className="btn2" onClick={() => void listen()}>
                Говорить по-немецки
              </button>
              <button className="btn2" onClick={() => rec.current?.stop()}>
                Стоп
              </button>
            </div>
            <p className="heard">{heard || 'скажи, например: «der Tisch, die Tische»'}</p>
          </>
        )}
      </div>

      <div>
        <div className="section">Озвучка</div>
        {speaks ? (
          <>
            <p className="mini-line">немецких голосов: {voices.length}</p>
            <label className="mini-line">
              <input type="checkbox" disabled={!session} checked={playback} onChange={(e) => togglePlayback(e.target.checked)} /> звук и в беззвучном
              режиме (audioSession: {session ? session.type : 'нет в браузере'})
            </label>
            {voices.length > 0 && (
              <select value={voice} onChange={(e) => setVoice(e.target.value)}>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} · {v.lang} · {v.localService ? 'на устройстве' : 'через сеть'}
                  </option>
                ))}
              </select>
            )}
            <div className="btnrow">
              <button className="btn2" onClick={() => say('der Tisch, die Tische')}>
                «der Tisch, die Tische»
              </button>
              <button className="btn2" onClick={() => say('Die Rechnung, bitte.')}>
                «Die Rechnung, bitte.»
              </button>
            </div>
          </>
        ) : (
          <p className="mini-line">в этом браузере нет</p>
        )}
      </div>

      {speaks && (
        <div>
          <div className="section">Названия букв</div>
          <p className="mini-line">нажми букву: голос должен сказать название, как написано на кнопке</p>
          <div className="btnrow">
            {letters
              .filter((l) => l.name)
              .sort((x, y) => x.glyph!.localeCompare(y.glyph!, 'de'))
              .map((l) => (
                <button key={l.id} className="btn2" onClick={() => say(l.lemma)}>
                  {l.glyph} · {l.name}
                </button>
              ))}
          </div>
        </div>
      )}

      <div>
        <div className="section">Журнал</div>
        {log.map((l, i) => (
          <p key={i} className="mini-line">
            {l}
          </p>
        ))}
      </div>
    </main>
  )
}
