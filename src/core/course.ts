// Курс (docs/course.md): модули по порядку. Модуль — слой над упражнениями: выбирает элементы и открывает упражнения,
// но ни одно упражнение и ни урок о модулях не знают — App передаёт уроку пул и предикат «упражнение открыто».
import type { How } from './types.ts'

export type Ref = { url: string; label: string; license: string }
// реплика: id — фраза Tatoeba (t:…), без него — из источника сцены
export type Line = { who: string; de: string; ru: string; id?: string }
export type Scene = { title: string; lead?: string; audio?: string; refs: Ref[]; lines: Line[] }
// таблица раздела: буквы и слова — из базы (звук, доля, перевод), правила и обороты — текст раздела
export type Table =
  | { kind: 'letters'; ids: string[] }
  | { kind: 'gloss'; rows: string[][] }
  | { kind: 'rules'; rows: string[][] }
  | { kind: 'phrases'; rows: string[][] }
export type Section = { id: string; title: string; text: string; table?: Table; note?: string; explains: string[]; refs: Ref[] }
// n — номер с 1; items — элементы по порядку показа; opens — id упражнений; steps — части: id разделов по порядку; read —
// разделы «Почитать»
export type Module = { id: string; n: number; title: string; goal: string; items: string[]; opens: string[]; dialog: Scene[]; sections: Section[]; steps: string[][]; read: string[] }

// часть модуля (docs/course.md, «Части»): страницы теории, потом занятие по всем элементам, которые они объясняют
export type Part = { sections: Section[]; items: string[] }
export function parts(m: Module): Part[] {
  const byId = new Map(m.sections.map((s) => [s.id, s]))
  return m.steps.map((ids) => {
    const sections = ids.flatMap((id) => byId.get(id) ?? [])
    const told = new Set(sections.flatMap((s) => s.explains))
    return { sections, items: m.items.filter((i) => told.has(i)) }
  })
}

// «Почитать» (docs/course.md, «Шаги модуля»): разделы без занятия — страницами, как теория части
export const reading = (m: Module): Part => ({ sections: m.sections.filter((s) => m.read.includes(s.id)), items: [] })

// подготовка модуля (docs/course.md, «Подготовка»): буквы и сочетания — сеткой, остальное — списки по разделам в порядке
// частей; в списке — элементы раздела в порядке модуля. letter — элемент алфавита
export type Prep = { letters: string[]; lists: { title: string; items: string[] }[] }
export function prep(m: Module, letter: (id: string) => boolean): Prep {
  const lists = parts(m)
    .flatMap((p) => p.sections)
    .map((s) => ({ title: s.title, items: m.items.filter((i) => !letter(i) && s.explains.includes(i)) }))
    .filter((l) => l.items.length > 0)
  return { letters: m.items.filter(letter), lists }
}

// тесты модуля (docs/course.md, «Тесты»): входы теста (id упражнений) и его подача; элемент модуля — в тесте своего входа
export type Test = { id: string; title: string; sub: string; exs: string[]; how: How }
export const TESTS: Test[] = [
  { id: 'abc', title: 'Алфавит', sub: 'как читается в слове', exs: ['alphabet'], how: 'word' },
  { id: 'tr', title: 'Переведите', sub: 'с русского на немецкий', exs: ['words', 'phrasebook'], how: 'ru' },
]

// выбранный модуль в пределах курса: настройка могла остаться от курса длиннее
export const current = (mods: Module[], n: number): Module | undefined => mods[Math.min(Math.max(1, n), mods.length) - 1]

// модули 1…n: их элементы по порядку курса и открытые упражнения
export function upTo(mods: Module[], n: number): { items: string[]; opens: Set<string> } {
  const on = mods.filter((m) => m.n <= n)
  return { items: on.flatMap((m) => m.items), opens: new Set(on.flatMap((m) => m.opens)) }
}

// модуль, который открывает упражнение, или null — упражнение откроет модуль, которого ещё нет
export const opener = (mods: Module[], ex: string): Module | null => mods.find((m) => m.opens.includes(ex)) ?? null

// раздел, который объясняет элемент или правило (по id): один на весь курс, его проверяет сборка
export function sectionOf(mods: Module[], id: string): { module: Module; section: Section; i: number } | null {
  for (const module of mods) {
    const i = module.sections.findIndex((s) => s.explains.includes(id))
    if (i >= 0) return { module, section: module.sections[i]!, i }
  }
  return null
}

// ссылка на фразу Tatoeba
export const tatoeba = (id: string) => `https://tatoeba.org/ru/sentences/show/${id.slice(2)}`
