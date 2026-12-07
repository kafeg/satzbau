// Немецкая озвучка (docs/app.md, «Озвучка»): запись носителя из пакета, если она есть, иначе голос системы.
// Единственное место, где приложение трогает speechSynthesis и Web Audio.
import { useSyncExternalStore } from 'react'
import { type Pack, clip, download, letters, remove, words } from '../store/media.ts'
import type { Progress } from '../store/offline.ts'
import { onPrefs, prefs } from './prefs.ts'

const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis
// есть ли озвучка в браузере вообще
export const speaks = synth !== null
const subs = new Set<() => void>()
// голос по умолчанию; null — немецкого ещё нет (Chrome отдаёт голоса не сразу, а событием voiceschanged)
let voice: SpeechSynthesisVoice | null = null

export const voices = (): SpeechSynthesisVoice[] => synth?.getVoices().filter((v) => /^de([-_]|$)/i.test(v.lang)) ?? []

// выбранный в настройках, потом de-DE на устройстве, потом любой de-DE, потом любой немецкий (de-AT, de-CH)
function best(): SpeechSynthesisVoice | null {
  const de = voices()
  const dd = de.filter((v) => v.lang.replace('_', '-') === 'de-DE')
  return de.find((v) => v.name === prefs().voice) ?? dd.find((v) => v.localService) ?? dd[0] ?? de[0] ?? null
}

const ready = () => (voice ??= best()) !== null

// пакеты записей: буквы (файл версии) и слова (скачанный по кнопке); records — что с пакетом слов, для настроек
let abc: Pack | null = null
let lex: Pack | null = null
let packs: Pack[] = []
export type Records = 'none' | 'old' | 'ok'
let records: Records = 'none'
const decoded = new Map<string, Promise<AudioBuffer | null>>()

const reset = () => {
  voice = best()
  subs.forEach((f) => f())
}
synth?.addEventListener('voiceschanged', reset)
onPrefs(reset)

function setWords(w: Pack | null, r: Records) {
  lex = w
  packs = [abc, lex].filter((p) => p !== null)
  records = r
  decoded.clear()
  reset()
}

void Promise.all([letters(), words()]).then(([l, w]) => {
  abc = l
  setWords(w?.pack ?? null, w ? (w.fresh ? 'ok' : 'old') : 'none')
})

export function onVoices(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

// есть ли чем говорить: немецкий голос или записи; нет — кнопок озвучки нет
const can = () => ready() || packs.length > 0
export const useGerman = (): boolean => useSyncExternalStore(onVoices, can, can)
// голос по умолчанию — для настроек: какой сейчас звучит
export const current = (): SpeechSynthesisVoice | null => (ready() ? voice : null)
export const useRecords = (): Records => useSyncExternalStore(onVoices, () => records)

export async function getRecords(progress: Progress, stop: AbortSignal): Promise<void> {
  setWords(await download(progress, stop), 'ok')
}

export async function dropRecords(): Promise<void> {
  await remove()
  setWords(null, 'none')
}

// Web Audio: контекст — с первого касания (iOS пускает звук только из жеста), дальше записи играют и без жеста
let ctx: AudioContext | null = null
const wake = () => {
  if (typeof AudioContext === 'undefined') return
  ctx ??= new AudioContext()
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
}
if (typeof addEventListener !== 'undefined') {
  addEventListener('pointerdown', wake, true)
  addEventListener('keydown', wake, true)
}

// текст целиком или «артикль слово» — ключи пакетов; иначе null (голос системы: голоса не смешиваем)
export function keysOf(text: string, has: (k: string) => boolean): string[] | null {
  if (has(text)) return [text]
  const m = /^(der|die|das) (\S.*)$/.exec(text)
  return m && has(m[1]!) && has(m[2]!) ? [m[1]!, m[2]!] : null
}

function buffer(key: string): Promise<AudioBuffer | null> {
  let b = decoded.get(key)
  if (!b) {
    const raw = packs.map((p) => clip(p, key)).find((x) => x !== null)
    b = raw && ctx ? ctx.decodeAudioData(raw).catch(() => null) : Promise.resolve(null)
    decoded.set(key, b)
  }
  return b
}

type On = {
  voice?: SpeechSynthesisVoice
  onstart?: () => void
  onend?: () => void
  onerror?: (e: SpeechSynthesisErrorEvent) => void
}

// номер речи: stop и новая речь делают прежнюю недействительной (запись ещё декодируется — не зазвучит)
let turn = 0
let sources: AudioBufferSourceNode[] = []

export const stop = () => {
  turn++
  for (const s of sources) s.stop()
  sources = []
  synth?.cancel()
}

// пауза между артиклем и словом, с
const GAP = 0.05

// контекст запускается не сразу (resume после первого касания): ждём до 0,3 с, потом — голос системы
const running = async (): Promise<boolean> =>
  ctx !== null &&
  (ctx.state === 'running' ||
    (await Promise.race([
      ctx.resume().then(
        () => true,
        () => false,
      ),
      new Promise<boolean>((r) => setTimeout(r, 300, false)),
    ])))

async function play(keys: string[], text: string, on: On) {
  const me = turn
  const bs = await Promise.all(keys.map(buffer))
  const ok = await running()
  if (me !== turn) return
  if (!ok || !ctx || bs.some((b) => b === null)) return speak(text, on)
  let t = ctx.currentTime + 0.02
  on.onstart?.()
  sources = bs.map((b, i) => {
    const s = ctx!.createBufferSource()
    s.buffer = b
    s.connect(ctx!.destination)
    s.start(t)
    t += b!.duration + GAP
    if (i === bs.length - 1) s.onended = () => me === turn && on.onend?.()
    return s
  })
}

function speak(text: string, on: On) {
  if (!synth) return
  // iOS: озвучка иногда «залипает» в состоянии speaking и молчит — cancel() перед speak() её сбрасывает
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'de-DE'
  ready()
  u.voice = on.voice ?? voice
  u.onstart = on.onstart ?? null
  u.onend = on.onend ?? null
  u.onerror = on.onerror ?? null
  synth.speak(u)
}

// запись, если есть все её части; иначе голос системы. Выбранный голос (on.voice — проба в настройках) — всегда голос
export function say(text: string, on: On = {}) {
  stop()
  const keys = on.voice ? null : keysOf(text, (k) => packs.some((p) => p.keys.has(k)))
  if (keys) {
    wake()
    void play(keys, text, on)
  } else speak(text, on)
}
