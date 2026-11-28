// Пул: слова уровня и ниже (и темы) в порядке показа новых (docs/app.md, «Урок», п. 3):
// сначала нижний уровень; в теме — её порядок, во всех темах — частотность. Темы — списки существительных:
// слова других частей речи тема не отбирает (спряжение идёт по классам глагола, docs/ex-conj.md).
import { LEVELS, type Level, type Theme, type Word } from './types.ts'

export function pool<W extends Word>(words: W[], level: Level, theme?: Theme): W[] {
  const top = LEVELS.indexOf(level)
  const at = theme ? new Map(theme.words.map((id, i) => [id, i])) : null
  const themed = (w: Word) => at !== null && w.pos === 'noun'
  const rank = (w: W) => (themed(w) ? at!.get(w.id)! : (w.freq ?? Number.MAX_SAFE_INTEGER))
  return words
    .filter((w) => LEVELS.indexOf(w.level) <= top && (!themed(w) || at!.has(w.id)))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.pos.localeCompare(b.pos) || rank(a) - rank(b) || a.lemma.localeCompare(b.lemma, 'de'))
}
