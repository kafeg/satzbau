import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'
import { hash, manifest } from './release.ts'

// база собирается tools/build.py; в деве её отдаёт сам Vite из корня, в сборке — с хешем в имени: неизменная база
// при обновлении не качается заново (docs/app.md, «Обновление»)
export const SRC = 'build/satzbau.sqlite.gz'
// тесты на настоящей базе (сначала `npm run data`) и самые долгие — медленный набор; остальное — быстрый, `npm run
// check:fast` во время работы (docs/app.md, «Сторожа»). Читает базу — только здесь: проверка в src/arch.test.ts
export const SLOW = ['src/sim.test.ts', 'src/store/db.test.ts', 'src/ui/screens.test.tsx']

// 0.2.N: 0.2 — из package.json, N — число коммитов (docs/data-model.md, «Версия»)
const MINOR = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version.split('.').slice(0, 2).join('.')
const VERSION = `${MINOR}.${execSync('git rev-list --count HEAD').toString().trim()}`

function db(name: string): Plugin {
  return {
    name: 'satzbau-db',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: name, source: readFileSync(SRC) })
    },
  }
}

// version.json — release.ts
function release(): Plugin {
  let out = ''
  return {
    name: 'satzbau-release',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir)
    },
    closeBundle() {
      writeFileSync(join(out, 'version.json'), JSON.stringify(manifest(out, VERSION)))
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
    test: {
      projects: [
        { extends: true, test: { name: 'fast', exclude: [...configDefaults.exclude, ...SLOW] } },
        // настоящая база и параллельно прогон ученика: на CI тест обзора по всей базе идёт дольше 5 с по умолчанию
        { extends: true, test: { name: 'slow', include: SLOW, testTimeout: 60_000 } },
      ],
    },
  }
})
