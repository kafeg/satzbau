// Пакеты записей носителей (docs/app.md, «Озвучка»; формат — tools/lib/media.py): буквы — файл версии, слова —
// скачанный по кнопке пакет (store/offline.ts). Пакет — заголовок JSON с ключами и записи m4a подряд.
import { type Progress, drop, save, saved } from './offline.ts'

export type Pack = { keys: Map<string, [number, number]>; data: ArrayBuffer; at: number }

export function parse(b: ArrayBuffer): Pack {
  const n = new DataView(b).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as {
    keys: Record<string, [number, number]>
  }
  return { keys: new Map(Object.entries(head.keys)), data: b, at: 4 + n }
}

// запись по ключу — копией: decodeAudioData забирает буфер себе
export function clip(p: Pack, key: string): ArrayBuffer | null {
  const k = p.keys.get(key)
  return k ? p.data.slice(p.at + k[0], p.at + k[0] + k[1]) : null
}

export async function letters(): Promise<Pack | null> {
  if (__MEDIA__.letters.size === 0) return null
  try {
    const r = await fetch(import.meta.env.BASE_URL + __MEDIA__.letters.path)
    return r.ok ? parse(await r.arrayBuffer()) : null
  } catch {
    return null
  }
}

// пакет слов на устройстве; fresh — тот же, что в этой версии приложения (в dev имя без хэша — сверяем и размер)
export async function words(): Promise<{ pack: Pack; fresh: boolean } | null> {
  const s = await saved()
  const fresh = s !== null && s.path === __MEDIA__.words.path && s.body.byteLength === __MEDIA__.words.size
  return s ? { pack: parse(s.body), fresh } : null
}

export const WORDS = __MEDIA__.words.size
export const download = async (progress: Progress, stop: AbortSignal): Promise<Pack> =>
  parse(await save(__MEDIA__.words.path, __MEDIA__.words.size, progress, stop))
export const remove = drop
