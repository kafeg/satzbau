import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// база собирается tools/build.py; в деве её отдаёт сам Vite из корня, в сборке — с хешем в имени: неизменная база
// при обновлении не качается заново (docs/app.md, «Обновление»)
const SRC = 'build/satzbau.sqlite.gz'
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex').slice(0, 16)
// 0.2.N: 0.2 — из package.json, N — число коммитов (docs/data-model.md, «Версия»)
const MINOR = JSON.parse(readFileSync('package.json', 'utf8')).version.split('.').slice(0, 2).join('.')
const VERSION = `${MINOR}.${execSync('git rev-list --count HEAD').toString().trim()}`

function db(name: string): Plugin {
  return {
    name: 'satzbau-db',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: name, source: readFileSync(SRC) })
    },
  }
}

// version.json — версия и все файлы сборки (путь, размер, хеш): по нему приложение проверяет обновление и ставит
// новую версию. sw.js в списке нет: его проверяет сам браузер, и он одинаков во всех версиях.
function release(): Plugin {
  let out = ''
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
  return {
    name: 'satzbau-release',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir)
    },
    closeBundle() {
      const files = walk(out)
        .map((f) => relative(out, f).split('\\').join('/'))
        .filter((p) => p !== 'sw.js' && p !== 'version.json' && !p.startsWith('.'))
        .sort()
        .map((path) => ({ path, size: statSync(join(out, path)).size, hash: hash(readFileSync(join(out, path))) }))
      writeFileSync(join(out, 'version.json'), JSON.stringify({ version: VERSION, files }))
    },
  }
}

export default defineConfig(({ command }) => {
  const DB = command === 'build' ? `build/satzbau.${hash(readFileSync(SRC))}.sqlite.gz` : SRC
  return {
    base: '/satzbau/',
    define: { __VERSION__: JSON.stringify(VERSION), __DB__: JSON.stringify(DB) },
    plugins: [react(), db(DB), release()],
    build: { target: 'es2022' },
  }
})
