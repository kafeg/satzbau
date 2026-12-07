import { ARTICLE, type Gender, type Noun, type Spot, type Word } from './types.ts'

// подпись «множественного нет»: кнопка множественного, строка форм в разборе и в итоге — у всех упражнений
export const NO_PLURAL = 'kein Pl.'

// Ответ письмом (docs/app.md, AnswerInput): без регистра, пробелов по краям и двойных; ae, oe, ue = ä, ö, ü и ss = ß.
// Обе стороны приводятся к одному виду и сравниваются целиком: «neue» не становится «neü», опечатка — не то же.
export const plain = (s: string) =>
  s.trim().replace(/\s+/g, ' ').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
export const same = (a: string, b: string) => plain(a) === plain(b)

// Ответ голосом: распознанное без знаков препинания и кавычек — «Du fährst.» → «Du fährst»
export const bare = (s: string) => s.replace(/[.,!?;:„“”"«»()]/g, ' ').replace(/\s+/g, ' ').trim()

// во фразе сказана вся фраза — слово на месте пропуска; иначе — сказанное целиком (одна форма или что-то другое)
export function gapOf(de: string, gap: { text: string; nth: number }, said: string): string {
  const words = (x: string) => bare(x).split(' ').filter(Boolean)
  const at = words(around(de, gap.text, gap.nth)[0]).length
  const want = words(de)
  const got = words(said)
  const whole = got.length === want.length && got.every((w, i) => i === at || same(w, want[i]!))
  return whole ? got[at]! : bare(said)
}

// буквы верного, которых в написанном нет (по общей подпоследовательности, без регистра): их подчёркиваем
export function misses(text: string, right: string): number[] {
  const a = [...text.trim().toLowerCase()]
  const b = [...right.toLowerCase()]
  const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!)
  const out: number[] = []
  let i = 0
  let j = 0
  while (j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      i++
      j++
    } else if (i < a.length && t[i + 1]![j]! >= t[i]![j + 1]!) i++
    else out.push(j++)
  }
  return out
}

// Фраза примера на три части вокруг nth-го вхождения слова целиком (не внутри другого слова).
export function around(de: string, word: string, nth: number): [string, string, string] {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'gu')
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(de))) {
    if (k++ === nth) return [de.slice(0, m.index), m[0], de.slice(m.index + m[0].length)]
  }
  return [de, '', '']
}

// Русское число с существительным: 1 день, 3 дня, 5 дней, 21 день.
// мегабайты по-русски: 3,1
export const mb = (n: number) => (n / 1e6).toFixed(1).replace('.', ',')

export function plural(n: number, [one, few, many]: [string, string, string]): string {
  const a = n % 10
  const b = n % 100
  if (a === 1 && b !== 11) return one
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few
  return many
}

// Когда повтор: «сегодня», «завтра», «через 3 дня».
export function when(days: number): string {
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'завтра'
  return `через ${days} ${plural(days, ['день', 'дня', 'дней'])}`
}

// Формы слова для озвучки: «der Tisch, die Tische»; pl — показанная форма множественного, без неё — «die Milch».
export function spoken(w: Noun, pl: string | undefined = w.plural[0]): string {
  const sg = `${ARTICLE[w.gender[0]!]} ${w.lemma}`
  return pl ? `${sg}, die ${pl}` : sg
}

// Артикль существительного и его цвет рода: «der» m, у слова только во мн. ч. — «die» pl; не существительное — null.
// Существительное везде пишется и звучит с артиклем
export function article(w: Word): { a: string; g: Gender | 'pl' } | null {
  if (w.pos !== 'noun') return null
  return w.number === 'pl' ? { a: 'die', g: 'pl' } : { a: ARTICLE[w.gender[0]!], g: w.gender[0]! }
}

// то же у слова записи алфавита (род — из базы)
export const spotArticle = (s: Spot): { a: string; g: Gender | 'pl' } | null =>
  s.g === null ? null : { a: s.g === 'pl' ? 'die' : ARTICLE[s.g], g: s.g }
