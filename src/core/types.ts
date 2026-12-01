// Типы ядра. Записи базы — docs/data-model.md, понятия приложения — docs/app.md.
export type Gender = 'm' | 'f' | 'n'
export const ARTICLE: Record<Gender, string> = { m: 'der', f: 'die', n: 'das' }
export type Level = 'A1' | 'A2' | 'B1'
// подача — пара «вопрос сверху + ответ снизу» (docs/app.md, «Подача»): вопрос — карточка слова, фраза с пропуском,
// раскладка, перевод (ru), слово на слух (listen), знакомство (intro: слово целиком, ответ — «Дальше»); ответ — кнопки
// (без суффикса), письмом (+write) или голосом (+speak). Какие пары у упражнения — только его Exercise.hows
export type Ask = 'word' | 'phrase' | 'board' | 'ru' | 'listen' | 'intro'
export type How = Ask | 'word+write' | 'phrase+write' | 'word+speak' | 'phrase+speak' | 'ru+write' | 'ru+speak'
export const HOWS: How[] = ['word', 'phrase', 'board', 'ru', 'listen', 'intro', 'word+write', 'phrase+write', 'word+speak', 'phrase+speak', 'ru+write', 'ru+speak']
export const askOf = (h: How): Ask => h.split('+')[0] as Ask
export const writes = (h: How): boolean => h.endsWith('+write')
export const speaks = (h: How): boolean => h.endsWith('+speak')
// ответ текстом — написанное или распознанное: читает упражнение (Exercise.read), проверяет его check
export const texted = (h: How): boolean => writes(h) || speaks(h)
// та же подача письмом: голосовую карточку заменяют письмом одним касанием («ответить письмом»)
export const writeOf = (h: How): How => (speaks(h) ? (`${askOf(h)}+write` as How) : h)

// подача записи журнала: раскладка до общего компонента писалась как 'sort'; неизвестная — основная (нет поля)
export function howOf(x: unknown): How | undefined {
  return x === 'sort' ? 'board' : HOWS.includes(x as How) ? (x as How) : undefined
}
export const LEVELS: Level[] = ['A1', 'A2', 'B1']

// Слово базы: запись words с полями своей части речи (docs/data-model.md, «Слово»). Различает pos.
export type Word = Noun | Verb

export type Noun = {
  id: string
  pos: 'noun'
  lemma: string
  gender: Gender[]
  plural: string[]
  number: 'sg' | 'pl'
  ru: string | null
  level: Level
  freq: number | null
  skip: Record<string, string>
}

// Глагол (docs/data-model.md, «Глагол»): у каждого лица и формы — варианты, первый — основной.
export type Verb = {
  id: string
  pos: 'verb'
  lemma: string
  // Präsens: ich, du, er/sie/es, wir, ihr, sie/Sie; пустой список — лица нет (es hagelt)
  pres: string[][]
  past: string[]
  pp: string[]
  aux: ('haben' | 'sein')[]
  // отделяемая приставка: формы «stehe auf»
  sep: boolean
  // Imperativ: du, ihr, Sie
  imp: string[][]
  // учим возвратное значение: sich freuen (вывод сборки по фразам, tools/verb_facts.py)
  refl: boolean
  // лица, о которых спрашиваем, у безличных (es regnet: только 3s); null — все лица с формой (вывод сборки)
  asked: string[] | null
  ru: string | null
  level: Level
  freq: number | null
  skip: Record<string, string>
}

// Тема: упорядоченный список id слов, порядок = порядок показа новых.
export type Theme = { id: string; title: string; words: string[] }

export type Example = {
  de: string
  tr: string
  // токен со словом: его текст и номер среди одинаковых токенов фразы
  word: string
  nth: number
  // отделяемая приставка глагола после него («steht … auf»), так же текстом и номером
  also?: { text: string; nth: number }
}

// Фраза для подачи «во фразе»: где в тексте пропуск и где спрашиваемое слово (как Example.word и nth);
// word: null — пропуск и есть слово (множественное: «Ich habe zwei ___.»)
export type Cloze = {
  de: string
  tr: string
  gap: { text: string; nth: number }
  word: { text: string; nth: number } | null
}

// Подсказка правила по полю слова (docs/rules.md): правило, его доля на всём словаре, верно ли оно для слова.
export type Hint = {
  text: string
  // что правило утверждает о поле: род («f») или тип множественного («-(e)n»); у «как у последней части» — 'head'
  value: string
  share: number
  n: number
  ok: boolean
  head: string | null
  sources: { url: string; at: string }[]
}

// Запись журнала: единственное, что приложение хранит (docs/app.md, «Журнал»).
export type Answer = {
  t: number
  ex: string
  word: string
  ok: 0 | 1
  given: string
  // подача: 'phrase', 'word+write'; нет поля — основная (так записаны ответы до подач)
  how?: How
}
