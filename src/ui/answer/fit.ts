// Шрифт по длине — одно правило для слова в карточке, строк раскладки и строки форм (docs/app.md, «Экран ответа»):
// элемент с классом fit получает --len — самый длинный текст в знаках; стили .fit берут такой размер, чтобы --len
// моноширинных знаков влезли в --fit-w (по умолчанию — ширина карточки), но не крупнее --fit-max. Слово не рвётся.
import type { CSSProperties } from 'react'

export function fitLen(texts: string[]): number {
  return Math.max(1, ...texts.map((t) => [...t].length))
}

export function fit(texts: string[]): CSSProperties {
  return { '--len': fitLen(texts) } as CSSProperties
}
