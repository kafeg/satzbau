// Сторожа архитектуры (docs/app.md, «Слои», «Сторожа»): правило — что нельзя, куда положить и где об этом написано.
// Упало — чини причину по сообщению; правило меняется только вместе с docs/app.md.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import ts from 'typescript'
import { expect, test } from 'vitest'
import { EXERCISES } from './core/exercises/index.ts'
import { SPEC } from './core/settings.ts'

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [join(dir, e.name)] : [],
  )
}

const text = (f: string) => readFileSync(f, 'utf8')
// код без комментариев: правила про код, а не про пояснения к нему
const code = (f: string) => text(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
// импорты файла по синтаксическому дереву (typescript), в любых кавычках: import … from, import '…', export … from,
// import() в коде и в типах, require(). values — какие значения берёт (import type не в счёт), '*' — весь модуль
type Import = { from: string; values: string[] }
const named = (xs: ts.NodeArray<ts.ImportSpecifier | ts.ExportSpecifier>) => xs.filter((x) => !x.isTypeOnly).map((x) => (x.propertyName ?? x.name).text)
function valuesOf(n: ts.ImportDeclaration | ts.ExportDeclaration): string[] {
  if (ts.isExportDeclaration(n)) return n.isTypeOnly ? [] : n.exportClause && ts.isNamedExports(n.exportClause) ? named(n.exportClause.elements) : ['*']
  const c = n.importClause
  if (!c || c.isTypeOnly) return []
  const b = c.namedBindings
  return [...(c.name ? ['default'] : []), ...(!b ? [] : ts.isNamespaceImport(b) ? ['*'] : named(b.elements))]
}
const PARSED = new Map<string, Import[]>()
function parsed(f: string): Import[] {
  if (PARSED.has(f)) return PARSED.get(f)!
  const out: Import[] = []
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      out.push({ from: n.moduleSpecifier.text, values: valuesOf(n) })
    } else if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === 'require'))) {
      const [a] = n.arguments
      out.push({ from: a && ts.isStringLiteralLike(a) ? a.text : '?', values: ['*'] })
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteral(n.argument.literal)) {
      out.push({ from: n.argument.literal.text, values: [] })
    }
    ts.forEachChild(n, visit)
  }
  visit(ts.createSourceFile(f, text(f), ts.ScriptTarget.Latest, true, f.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS))
  PARSED.set(f, out)
  return out
}
const imports = (f: string) => parsed(f).map((i) => i.from)
// относительный импорт → путь файла от корня (src/ui/answer/view.ts); пакеты — как есть
const resolve = (f: string, i: string) => (i.startsWith('.') ? normalize(join(dirname(f), i)) : i)
const deps = (f: string) => imports(f).map((i) => resolve(f, i))

const ALL = files('src')
const under = (dir: string) => ALL.filter((f) => f.startsWith(dir))

test('ядро не знает ни экранов, ни браузера', () => {
  const bad = files('src/core').flatMap((f) =>
    imports(f).filter((i) => /\/(store|ui)\//.test(i) || /^(react|sql\.js)/.test(i)).map((i) => `${f}: ${i}`),
  )
  const browser = files('src/core').filter((f) => /\b(window|document|indexedDB|localStorage|navigator)\b/.test(text(f)))
  expect([...bad, ...browser]).toEqual([])
})

test('ядро без часов и случайности: время и случайность — параметром (тесты и прогон ученика детерминированы)', () => {
  const bad = under('src/core').filter((f) => /\bDate\.now\(|\bnew Date\(\)|\bMath\.random\b/.test(code(f)))
  expect(bad, 'Date.now(), new Date(), Math.random — в ui/, ядру — параметром now / rnd').toEqual([])
})

test('хранилище не знает экранов', () => {
  const bad = files('src/store').flatMap((f) => imports(f).filter((i) => /\/ui\/|^react/.test(i)).map((i) => `${f}: ${i}`))
  expect(bad).toEqual([])
})

// одно место для каждого API браузера (docs/app.md, «Слои», «Озвучка», «Обновление»)
const OWNERS: [string, RegExp | ((f: string) => boolean), (f: string) => boolean][] = [
  ['SQL (sql.js) — только store/db.ts', (f) => imports(f).some((i) => /^sql\.js(\/|$)/.test(i)), (f) => f === 'src/store/db.ts'],
  ['IndexedDB — только store/journal.ts', /\bindexedDB\b/, (f) => f === 'src/store/journal.ts'],
  ['Cache API и service worker — только store/offline.ts', /\b(caches|serviceWorker)\b/, (f) => f === 'src/store/offline.ts'],
  ['сеть (fetch) — только store/', /\bfetch\(/, (f) => f.startsWith('src/store/')],
  ['озвучка (speechSynthesis, Web Audio) — только ui/speech.ts', /\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b|\bAudioContext\b/, (f) => f === 'src/ui/speech.ts'],
  ['распознавание речи и микрофон — только ui/listen.ts', /SpeechRecognition|getUserMedia/, (f) => f === 'src/ui/listen.ts'],
]

test.each(OWNERS)('%s', (_, uses, ok) => {
  expect(ALL.filter((f) => (uses instanceof RegExp ? uses.test(code(f)) : uses(f)) && !ok(f))).toEqual([])
})

const isExercise = (f: string) => /^src\/(core|ui)\/exercises\/(?!index\.ts$)[^/]+$/.test(f) && !f.endsWith('/exercise.ts')
const CONTRACTS = ['src/core/exercises/exercise.ts', 'src/ui/answer/view.ts']

test('общие части экрана (ui/answer/) не знают упражнений, реестров и экранов', () => {
  const bad = under('src/ui/answer/').flatMap((f) =>
    deps(f)
      .filter((d) => /^src\/(ui|core)\/exercises\//.test(d) || /^src\/ui\/[A-Z]\w*\.tsx$/.test(d))
      .filter((d) => !CONTRACTS.includes(d))
      .map((d) => `${f} → ${d}`),
  )
  expect(bad, 'данные упражнения приходят через View (ui/answer/view.ts) от Lesson — docs/app.md, «Экран ответа»').toEqual([])
})

test('упражнение не знает других упражнений и реестров; экран упражнения берёт из ядра только своё', () => {
  const bad = ALL.filter(isExercise).flatMap((f) => {
    const own = `src/core/exercises/${f.split('/').pop()!.replace(/\.tsx?$/, '').toLowerCase()}.ts`
    return deps(f)
      .filter((d) => /^src\/(core|ui)\/exercises\//.test(d) && !CONTRACTS.includes(d) && !(f.startsWith('src/ui/') && d === own))
      .map((d) => `${f} → ${d}`)
  })
  expect(bad, 'общее для нескольких упражнений — в core/ (verb.ts, text.ts) или ui/answer/ — docs/app.md, «Упражнение»').toEqual([])
})

test('конкретное упражнение импортирует только его реестр (и экран — своё ядро)', () => {
  const bad = ALL.filter((f) => !isExercise(f)).flatMap((f) =>
    deps(f)
      .filter((d) => isExercise(d) && !(f === `src/${d.split('/')[1]}/exercises/index.ts`))
      .map((d) => `${f} → ${d}`),
  )
  expect(bad, 'сборщик урока и экраны берут упражнение из реестра по id — EXERCISES, viewOf').toEqual([])
})

test('курс — слой над упражнениями: упражнения, урок и его ход не знают модулей, курс — упражнений', () => {
  const COURSE = 'src/core/course.ts'
  const lesson = [...under('src/core/exercises/'), 'src/core/lesson.ts', 'src/core/run.ts']
  const bad = [
    ...lesson.filter((f) => deps(f).includes(COURSE)).map((f) => `${f} → ${COURSE}`),
    ...deps(COURSE).filter((d) => lesson.includes(d)).map((d) => `${COURSE} → ${d}`),
  ]
  expect(bad, 'модуль открывает упражнения предикатом из App — docs/app.md, «Слои»').toEqual([])
})

test('в общем коде нет веток по id упражнения', () => {
  const ids = EXERCISES.map((e) => e.id)
  // Noun['gender'], w['plural'] — поле слова (оно бывает тёзкой упражнения), а не ветка по id; pos: 'adj', pos === 'adj',
  // case 'adj' (switch по части речи) — часть речи, тёзка упражнения «adj»
  const re = new RegExp(`(?<!\\[\\s*|pos: |pos [!=]== |case )['"\`](${ids.join('|')})['"\`](?!\\s*\\])`)
  const bad = ALL.filter((f) => !/^src\/(core|ui)\/exercises\//.test(f)).flatMap((f) => {
    const m = re.exec(code(f))
    return m ? [`${f}: ${m[0]}`] : []
  })
  expect(bad, 'что отличает упражнение — полем Exercise или View, а не if (id === …) — docs/app.md, «Упражнение»').toEqual([])
})

test('нет циклов импорта (и по import type)', () => {
  const graph = new Map(ALL.map((f) => [f, deps(f).filter((d) => ALL.includes(d))]))
  const cycles: string[] = []
  const state = new Map<string, 'open' | 'done'>()
  const walk = (f: string, path: string[]) => {
    if (state.get(f) === 'done') return
    if (state.get(f) === 'open') return void cycles.push([...path.slice(path.indexOf(f)), f].join(' → '))
    state.set(f, 'open')
    for (const d of graph.get(f)!) walk(d, [...path, f])
    state.set(f, 'done')
  }
  for (const f of ALL) walk(f, [])
  expect(cycles, 'общий тип или функцию — в отдельный модуль, который импортируют оба (как exercise.ts, view.ts)').toEqual([])
})

test('зависимости приложения — закрытый список: новая — решением, а не попутно', () => {
  const pkg = JSON.parse(text('package.json')) as { dependencies: Record<string, string> }
  // меняя список, допиши причину в docs/app.md, «Сторожа»; пакет проверь: есть ли он на npm и тот ли это
  expect(Object.keys(pkg.dependencies).sort()).toEqual(['react', 'react-dom', 'sql.js', 'ts-fsrs'])
})

// docs/app.md, «Настройки»: одна точка правды — описание core/settings.ts, хранилище ui/prefs.ts. Весь src/**, кроме тестов.
test('настройки: localStorage — только ui/prefs.ts; значения по умолчанию и разбор — только через описание', () => {
  const ls = ALL.filter((f) => /\b(localStorage|sessionStorage)\b/.test(text(f)) && !f.endsWith('ui/prefs.ts'))
  // значение по умолчанию из описания берёт только оно само: ни DEFAULTS, ни SPEC.x.def снаружи
  const defs = ALL.filter((f) => /\bDEFAULTS\b|\.def\b/.test(text(f)) && !f.endsWith('core/settings.ts'))
  // из описания снаружи — только списки значений и типы; parse — только хранилищу
  const bad = ALL.filter((f) => f !== 'src/core/settings.ts').flatMap((f) => {
    const ok = ['SPEC', 'SCHEMES', 'VARIES', ...(f === 'src/ui/prefs.ts' ? ['parse'] : [])]
    return parsed(f)
      .filter((i) => resolve(f, i.from).replace(/\.ts$/, '') === 'src/core/settings')
      .flatMap((i) => i.values.filter((x) => !ok.includes(x)).map((x) => `${f}: ${x === '*' ? 'весь модуль' : x}`))
  })
  expect({ ls, defs, bad }).toEqual({ ls: [], defs: [], bad: [] })
})

// Очевидные повторы умолчаний литералом: имя настройки и её значение в одной строке после ?? || = : или ( —
// `p.size ?? 10`, `const SIZE = 10`, `perDay: 20`, `const [size, setSize] = useState(10)`. Без имени в строке
// (`useState(20)` под другим именем) не видно — это ловит ревью. level, topic, vary — значения предметные (A1, phrase),
// их литералы законны; флаги true/false — слишком общие.
test('настройки: значение не повторяется литералом рядом с именем настройки', () => {
  const keys = ['perDay', 'size', 'scheme'] as const
  const bad = ALL.filter((f) => f !== 'src/core/settings.ts').flatMap((f) =>
    keys.flatMap((k) => {
      const names = [k, k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()]
      const vals = SPEC[k].xs.map((v) => (typeof v === 'number' ? `${v}\\b` : `'${v}'`))
      const re = new RegExp(`(?<![-\\w])(${names.join('|')})(?![-\\w])[^\\n]*?(\\?\\?|\\|\\||=|:|\\()\\s*(${vals.join('|')})`)
      return code(f).split('\n').filter((l) => re.test(l)).map((l) => `${f}: ${l.trim()}`)
    }),
  )
  expect(bad, 'значение — из prefs() / usePrefs() или параметром; по умолчанию — только SPEC в core/settings.ts').toEqual([])
})

test('настройки: ядро получает их параметрами без своих значений по умолчанию', async () => {
  const { overview, build, steps } = await import('./core/lesson.ts')
  // Function.length — число параметров до первого со значением по умолчанию
  expect([overview.length, build.length, steps.length]).toEqual([6, 3, 5])
})

// быстрый набор (npm run check:fast) идёт без `npm run data` и без долгого прогона ученика: тест на настоящей базе — в SLOW
test('тесты на настоящей базе — в медленном наборе', async () => {
  const { SLOW, SRC } = await import('../vite.config.ts')
  const tests = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? tests(join(dir, e.name)) : e.name.includes('.test.') ? [join(dir, e.name)] : [],
    )
  const bad = tests('src').filter((f) => ['\'', '"', '`'].some((q) => text(f).includes(q + SRC + q)) && !SLOW.includes(f))
  expect(bad, 'добавь файл в SLOW в vite.config.ts').toEqual([])
})

// карта файлов в docs/app.md, «Файлы» — по ней работают сессии: дерево по отступам, каталог — строка «имя/», файлы — имена
// .ts/.tsx в начале строки (одно или несколько подряд) в ближайшем каталоге с меньшим отступом
test('docs/app.md, «Файлы»: каждый файл src/ в карте, и каждый файл карты есть', () => {
  const doc = text('docs/app.md')
  const from = doc.indexOf('## Файлы\n```\n')
  const block = doc.slice(from, doc.indexOf('```\n', from + 12)).split('\n').slice(2)
  const stack: { indent: number; path: string }[] = []
  const listed: string[] = []
  for (const line of block) {
    const indent = line.length - line.trimStart().length
    const tokens = line.trim().split(/\s+/)
    while (stack.length && stack[stack.length - 1]!.indent >= indent) stack.pop()
    const dir = stack[stack.length - 1]?.path ?? ''
    if (/^[\w-]+\/$/.test(tokens[0] ?? '')) {
      stack.push({ indent, path: dir + tokens[0] })
      continue
    }
    for (const t of tokens) {
      if (!/^[\w.-]+\.tsx?$/.test(t)) break
      listed.push(dir + t)
    }
  }
  const src = listed.filter((f) => f.startsWith('src/'))
  expect(ALL.filter((f) => !src.includes(f)), 'нет в карте — допиши строку в docs/app.md, «Файлы»').toEqual([])
  expect(src.filter((f) => !ALL.includes(f)), 'в карте, но файла нет — поправь docs/app.md, «Файлы»').toEqual([])
})
