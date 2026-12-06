// Настройки и сохранённое состояние приложения — одно описание, одна точка правды (docs/app.md, «Настройки»):
// ключ, значение по умолчанию, допустимые значения. Значения по умолчанию есть только здесь; хранит их ui/prefs.ts,
// ядро получает параметрами. Новая настройка добавляется только сюда.

// read — сохранённое значение, если оно допустимо (неизвестное — undefined, тогда по умолчанию)
type Spec<T> = { def: T; read: (v: unknown) => T | undefined }

const one = <T extends string | number>(def: T, xs: readonly T[]) => ({ def, xs, read: (v: unknown) => (xs.includes(v as T) ? (v as T) : undefined) })
const flag = (def: boolean): Spec<boolean> => ({ def, read: (v) => (typeof v === 'boolean' ? v : undefined) })
const text = (def: string): Spec<string> => ({ def, read: (v) => (typeof v === 'string' ? v : undefined) })
const time = (def: number): Spec<number> => ({ def, read: (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined) })
const whole = (def: number): Spec<number> => ({ def, read: (v) => (Number.isInteger(v) && (v as number) >= 1 ? (v as number) : undefined) })
// итоги модулей: id модуля → [верно с первого раза, вопросов] последней проверки
const scores = (): Spec<Record<string, [number, number]>> => ({
  def: {},
  read: (v) =>
    v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => Array.isArray(x) && x.length === 2 && x.every(Number.isInteger))
      ? (v as Record<string, [number, number]>)
      : undefined,
})
// подмножество списка: неизвестные элементы отбрасываются, остальные остаются
const some = <T extends string>(def: readonly T[], xs: readonly T[]) => ({
  def,
  xs,
  read: (v: unknown) => (Array.isArray(v) ? xs.filter((x) => v.includes(x)) : undefined),
})

export const SCHEMES = ['auto', 'light', 'dark'] as const
export type Scheme = (typeof SCHEMES)[number]
// что в подачах повторов можно выключить: вопрос фразой, раскладкой (vary) и ответ письмом (write); основная — всегда
export const VARIES = ['phrase', 'board'] as const
export type Vary = (typeof VARIES)[number] | 'write' | 'speak'

export const SPEC = {
  // занятие
  perDay: one(20, [10, 20, 30]),
  size: one(10, [10, 15, 20]),
  vary: some<Vary>(VARIES, VARIES),
  // письмо — своим ключом: настройки хранятся целиком, и в сохранённом vary его нет — в списке оно читалось бы выключенным
  write: flag(true),
  // голос — так же, своим ключом (say занят кнопкой «послушать»)
  speak: flag(true),
  // звук: кнопка «послушать», голос по имени ('' — лучший немецкий на устройстве, ui/speech.ts)
  say: flag(true),
  voice: text(''),
  // вид
  scheme: one<Scheme>('auto', SCHEMES),
  keys: flag(true),
  // обновления: проверять сами (не чаще раза в сутки); выключено — приложение само в сеть не ходит
  autoCheck: flag(false),
  // модуль курса, номер с 1 — выбирается на вкладке «Курс» (docs/course.md); больше курса — последний модуль
  module: whole(1),
  // итог модуля — счёт последней проверки (docs/course.md, «Модуль»): удобство, а не прогресс
  scores: scores(),
  // состояние: подсказку про беззвучный режим уже показали; версия прошлого запуска; время последней проверки обновлений;
  // когда первая установка версии на устройство не удалась (повтор — не чаще раза в сутки)
  said: flag(false),
  version: text(''),
  checked: time(0),
  failed: time(0),
}

export type Prefs = { -readonly [K in keyof typeof SPEC]: (typeof SPEC)[K]['def'] extends readonly (infer U)[] ? U[] : (typeof SPEC)[K]['def'] }

// списки копируются: настройки не делят массив с описанием
const own = <T,>(v: T): T => (Array.isArray(v) ? ([...v] as T) : v)

export const DEFAULTS = Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, own(s.def)])) as Prefs

// сохранённое → настройки: неизвестное или битое значение — по умолчанию, лишние ключи — мимо
export function parse(raw: unknown): Prefs {
  const x = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, own((s.read as (v: unknown) => unknown)(x[k]) ?? s.def)])) as Prefs
}
