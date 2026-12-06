// Вопрос показа (Card.q): выбор по случайности и ответ «вопрос|ответ» — по нему после ошибки тот же вопрос. Так пишут
// ответ «Алфавит» (n:Schule|s), клетки правила (фраза|kein) и «Числа» (47|siebenundvierzig)
export const answerOf = (q: string, given: string) => `${q}|${given}`
export const givenOf = (a: string) => a.slice(a.lastIndexOf('|') + 1)
// элемент xs по r ∈ [0, 1): каждый с равной долей
export const pick = <T>(xs: readonly T[], r: number): T => xs[Math.min(xs.length - 1, Math.floor(r * xs.length))]!
export const askedOf = (a: string) => (a.includes('|') ? a.slice(0, a.lastIndexOf('|')) : null)
