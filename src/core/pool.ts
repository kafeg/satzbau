// Пул: слова уровня и ниже (и темы) в порядке показа новых (docs/app.md, «Урок», п. 3):
// сначала нижний уровень; в теме — её порядок, во всех темах — частотность. Тема отбирает слова (существительные,
// глаголы, прилагательные); буквы, клетки правила и числа — не слова, их тема не трогает.
import { LEVELS, type Level, type Theme, type Word, isLexeme } from './types.ts'

export function pool<W extends Word>(words: W[], level: Level, theme?: Theme): W[] {
  const top = LEVELS.indexOf(level)
  const at = theme ? new Map(theme.words.map((id, i) => [id, i])) : null
  const themed = (w: Word) => at !== null && isLexeme(w)
  const rank = (w: W) => (themed(w) ? at!.get(w.id)! : (w.freq ?? Number.MAX_SAFE_INTEGER))
  return words
    .filter((w) => LEVELS.indexOf(w.level) <= top && (!themed(w) || at!.has(w.id)))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.pos.localeCompare(b.pos) || rank(a) - rank(b) || a.lemma.localeCompare(b.lemma, 'de'))
}
