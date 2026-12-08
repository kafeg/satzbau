// Типы ядра. Записи базы — docs/data-model.md, понятия приложения — docs/app.md.
export type Gender = 'm' | 'f' | 'n'
export const ARTICLE: Record<Gender, string> = { m: 'der', f: 'die', n: 'das' }
export type Level = 'A1' | 'A2' | 'B1'
// подача — пара «вопрос сверху + ответ снизу» (docs/app.md, «Подача»): вопрос — карточка слова, фраза с пропуском,
// раскладка, перевод (ru), слово на слух (listen), транскрипция (ipa), знакомство (intro: слово целиком, ответ — «Дальше»); ответ — кнопки
// (без суффикса), письмом (+write) или голосом (+speak). Какие пары у упражнения — только его Exercise.hows
export type Ask = 'word' | 'phrase' | 'board' | 'ru' | 'listen' | 'ipa' | 'intro'
export type How = Ask | 'word+write' | 'phrase+write' | 'word+speak' | 'phrase+speak' | 'ru+write' | 'ru+speak' | 'listen+write'
export const HOWS: How[] = ['word', 'phrase', 'board', 'ru', 'listen', 'ipa', 'intro', 'word+write', 'phrase+write', 'word+speak', 'phrase+speak', 'ru+write', 'ru+speak', 'listen+write']
export const askOf = (h: How): Ask => h.split('+')[0] as Ask
export const writes = (h: How): boolean => h.endsWith('+write')
export const speaks = (h: How): boolean => h.endsWith('+speak')
// ответ текстом — написанное или распознанное: читает упражнение (Exercise.text), проверяет его check
export const texted = (h: How): boolean => writes(h) || speaks(h)
// та же подача письмом: голосовую карточку заменяют письмом одним касанием («ответить письмом»)
export const writeOf = (h: How): How => (speaks(h) ? (`${askOf(h)}+write` as How) : h)

// подача записи журнала: раскладка до общего компонента писалась как 'sort'; неизвестная — основная (нет поля)
export function howOf(x: unknown): How | undefined {
  return x === 'sort' ? 'board' : HOWS.includes(x as How) ? (x as How) : undefined
}
export const LEVELS: Level[] = ['A1', 'A2', 'B1']

// Элемент базы — карточка «упражнение + элемент»: слово (запись words с полями своей части речи, docs/data-model.md,
// «Слово»), буква алфавита (letters), клетка правила (cells, docs/app.md, «Карточка и элемент»), ступень чисел
// (numbers) или готовая фраза модуля (phrases). Различает pos.
export type Word = Lexeme | Letter | Cell | Num | Phrase
export type Lexeme = Noun | Verb | Bare
export const isLexeme = (w: Word): w is Lexeme =>
  w.pos === 'noun' || w.pos === 'verb' || w.pos === 'adj' || w.pos === 'conjunction' || w.pos === 'question' || w.pos === 'formula'

export type Noun = {
  id: string
  pos: 'noun'
  lemma: string
  gender: Gender[]
  plural: string[]
  number: 'sg' | 'pl'
  ru: string | null
  // транскрипция Викисловаря, как в словаре: [ˈvasɐ]; нет в выписке — null
  ipa: string | null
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
  // Präteritum по лицам, как pres: war, warst, war, waren, wart, waren
  past: string[][]
  pp: string[]
  aux: ('haben' | 'sein')[]
  // отделяемая приставка: формы «stehe auf»
  sep: boolean
  // Imperativ: du, ihr, Sie
  imp: string[][]
  // учим возвратное значение: sich freuen (вывод сборки по фразам, tools/lib/verb_facts.py)
  refl: boolean
  // лица, о которых спрашиваем, у безличных (es regnet: только 3s); null — все лица с формой (вывод сборки)
  asked: string[] | null
  // Präteritum спрашиваем: в разговоре прошедшее у глагола — Präteritum (sein, haben; rules/past.yaml, вывод сборки)
  preterite: boolean
  ru: string | null
  // транскрипция Викисловаря, как в словаре: [ˈvasɐ]; нет в выписке — null
  ipa: string | null
  level: Level
  freq: number | null
  skip: Record<string, string>
}

// Слово без форм (docs/data-model.md, «Прилагательное», «Союз и вопросительное слово», «Оборот»): прилагательное (форм
// пока нет), союз, вопросительное слово, оборот (guten Tag, danke) — лемма и перевод
export type Bare = {
  id: string
  pos: 'adj' | 'conjunction' | 'question' | 'formula'
  lemma: string
  ru: string | null
  // транскрипция Викисловаря, как в словаре: [ˈvasɐ]; нет в выписке — null
  ipa: string | null
  level: Level
  freq: number | null
  skip: Record<string, string>
}

// Слово курса, где звук буквы на месте (tools/lib/letters.py): буквы — lemma[at, at + len); g — цвет рода, у глагола null
export type Spot = { id: string; de: string; g: Gender | 'pl' | null; ru: string; at: number; len: number }

// Буква или сочетание алфавита (docs/ex-alphabet.md): lemma — как пишется строчными (b, sch). Буква — с названием
// (glyph B, name Be); звук ≈ по-русски — у той, у которой есть правило звука. ru — всегда null: перевода у буквы нет
export type Letter = {
  id: string
  pos: 'letter'
  // id без «l:»: у записи по месту в слове — с меткой («-d»); как пишутся буквы — graph («d»)
  lemma: string
  graph: string
  glyph: string | null
  name: string | null
  nameIpa: string | null
  sound: string | null
  ipa: string | null
  // условие звука: «в начале слова», «перед гласной»
  when: string | null
  // варианты «какие буквы?» — на слух другие; «какая буква?» — буквы с похожими названиями
  near: string[]
  like: string[]
  words: Spot[]
  // доля правила звука на словах курса
  total: number
  ok: number
  // порядок новых
  n: number
  ru: null
  level: Level
  freq: null
  skip: Record<string, string>
}

// Фраза клетки правила (tools/lib/cells.py): пропуск и решающее — [начало, длина] в тексте; words — слова курса во фразе;
// buttons — кнопки этой фразы (Nominativ, Akkusativ: der, den; формы по роду: mein, meine), null — кнопки правила (nicht,
// kein); right — верная кнопка этой фразы (окончание прилагательного, форма по роду), null — по клетке; why — вариант
// правила
export type Frame = {
  id: string
  de: string
  tr: string
  gap: [number, number]
  mark: [number, number]
  words: string[]
  buttons: string[] | null
  right: string | null
  why: number
}

// Клетка правила (docs/app.md, «Карточка и элемент»): один случай правила — у nicht или kein их три, у Nominativ или
// Akkusativ три, у окончаний прилагательных три. lemma — крупно на знакомстве; answer — ответ клетки (kein, nicht;
// nom, acc — какая из пары фразы; ending — у каждой фразы свой, Frame.right);
// text и pairs — знакомство; why — варианты правила строкой в разборе, {} — решающее во фразе, *…* — жирным; frames —
// фразы, первые — на знакомстве. Карточка клетки — как у слова: тот же ключ, журнал, повторы
export type Cell = {
  id: string
  pos: 'cell'
  rule: string
  lemma: string
  answer: string
  text: string
  pairs: [string, string][]
  why: string[]
  frames: Frame[]
  // порядок новых
  n: number
  ru: null
  level: Level
  freq: null
  skip: Record<string, string>
}

// Ступень чисел (docs/ex-num.md): одна ступень правила сложения — 0–12, 13–19, десятки, 21–99, сотни. lemma — крупно на
// знакомстве («21–99»); text — правило ступени; shown — числа знакомства; words — числа ступени и их написания, первое —
// основное (hundert; einhundert тоже верно). Вопрос карточки — число
export type Num = {
  id: string
  pos: 'num'
  lemma: string
  text: string
  shown: number[]
  words: [number, string[]][]
  // порядок новых
  n: number
  ru: null
  level: Level
  freq: null
  skip: Record<string, string>
}

// Готовая фраза модуля (docs/ex-phrasebook.md): фраза Tatoeba целиком — lemma, ru — её прямой перевод человеком;
// n — порядок по курсу
export type Phrase = {
  id: string
  pos: 'phrase'
  lemma: string
  ru: string
  // транскрипция по словам из выписки Викисловаря: [viː ɡeːt ɛs diːɐ̯]
  ipa: string | null
  n: number
  level: Level
  freq: null
  skip: Record<string, string>
}

// транскрипция элемента, где она есть: у слова — Викисловаря, у фразы — по словам; у буквы своя (звук), не эта
export const ipaOf = (w: Word): string | null => (isLexeme(w) || w.pos === 'phrase' ? w.ipa : null)
// в вопросе не немецкое (перевод, транскрипция) — варианты ответа немецкие
export const toDe = (h: How): boolean => askOf(h) === 'ru' || askOf(h) === 'ipa'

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

// Фраза для подачи «во фразе»: где в тексте пропуск и что подчёркнуто (как Example.word и nth): спрашиваемое слово
// («___ Hund» у рода) или вторая часть рамки у глагола — приставка («Wann ___ du auf?»), инфинитив модального
// («Du ___ gehen.»); word: null — пропуск и есть слово (множественное: «Ich habe zwei ___.»)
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
