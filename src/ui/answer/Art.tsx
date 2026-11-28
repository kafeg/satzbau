// Метка артикля цветом рода: der синий, die красный, das зелёный, множественное жёлтое (docs/ex-gender.md);
// v — форма глагола в пропуске фразы: цвет ответа, не рода.
import { ARTICLE, type Gender } from '../../core/types.ts'

export type Tone = Gender | 'pl' | 'v'

export function Art({ g, text }: { g: Tone; text?: string }) {
  return <span className={`art g-${g}`}>{text ?? (g === 'pl' ? 'die' : g === 'v' ? '' : ARTICLE[g])}</span>
}
