// Распознавание речи для ответа голосом (docs/app.md, «Экран ответа», AnswerVoice) — единственное место урока с
// SpeechRecognition и микрофоном. Распознаёт браузер: на iPhone — устройство, в Chrome — сервис через сеть.
// На iPhone второй запуск распознавания работает, только если микрофон открыт заранее и держится, а объект
// распознавания — новый на каждое нажатие (docs/app.md, «Проверка голоса»): микрофон открывает первое нажатие,
// закрывает release() в конце урока.

type Rec = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  start(): void
  stop(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

const win = typeof window === 'undefined' ? {} : (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec })
const SR = () => win.SpeechRecognition ?? win.webkitSpeechRecognition

// почему не вышло: не расслышал, микрофон запрещён, нет связи с распознаванием, браузер не распознаёт, микрофона нет
export type Fail = 'quiet' | 'denied' | 'network' | 'none' | 'mic'
export type Mic = 'granted' | 'prompt' | 'denied' | 'unknown'

// есть ли распознавание речи в этом браузере (в Firefox нет)
export const hears = () => !!SR()

let stream: MediaStream | null = null

// разрешение микрофона заранее, если браузер его сообщает (Safari, Chrome); иначе — unknown
export async function mic(): Promise<Mic> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' })).state
  } catch {
    return 'unknown'
  }
}

const FAILS: Record<string, Fail> = { 'no-speech': 'quiet', aborted: 'quiet', 'not-allowed': 'denied', 'service-not-allowed': 'denied', network: 'network', 'audio-capture': 'mic' }

// Слушает до паузы: live — распознанное по ходу, done — первый вариант целиком, fail — почему не вышло.
// Возвращает «стоп»: нажал ещё раз — распознаётся то, что успел сказать.
export function listen(on: { live(t: string): void; done(t: string): void; fail(f: Fail): void }): () => void {
  const Ctor = SR()
  let rec: Rec | null = null
  let stopped = false
  if (!Ctor) {
    queueMicrotask(() => on.fail('none'))
    return () => {}
  }
  void (async () => {
    try {
      stream ??= await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      return on.fail(e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'mic')
    }
    if (stopped) return on.fail('quiet')
    const r = new Ctor()
    r.lang = 'de-DE'
    r.interimResults = true
    r.maxAlternatives = 1
    r.continuous = false
    let text = ''
    let failed = false
    r.onresult = (e) => {
      text = Array.from(e.results, (x) => x[0]?.transcript ?? '').join(' ')
      on.live(text)
    }
    r.onerror = (e) => {
      failed = true
      on.fail(FAILS[e.error] ?? 'quiet')
    }
    r.onend = () => {
      if (failed) return
      if (text.trim()) on.done(text)
      else on.fail('quiet')
    }
    rec = r
    r.start()
  })()
  return () => {
    stopped = true
    rec?.stop()
  }
}

// конец урока: микрофон закрыт
export function release() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}
