import { execSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'
import { hash, manifest } from './release.ts'

// база собирается tools/build.py; в деве её отдаёт сам Vite из корня, в сборке — с хешем в имени: неизменная база
// при обновлении не качается заново (docs/app.md, «Обновление»)
export const SRC = 'build/satzbau.sqlite.gz'
// пакеты записей (tools/lib/media.py): буквы — файл версии, слова — по кнопке в настройках, в version.json их нет
const PACKS = { letters: 'build/media-letters.bin', words: 'build/media-words.bin' }
// тесты на настоящей базе (сначала `npm run data`) и самые долгие — медленный набор; остальное — быстрый, `npm run
// check:fast` во время работы (docs/app.md, «Сторожа»). Читает базу — только здесь: проверка в src/arch.test.ts
export const SLOW = ['src/sim.test.ts', 'src/store/db.test.ts', 'src/ui/screens.test.tsx']

// 0.2.N: 0.2 — из package.json, N — число коммитов (docs/data-model.md, «Версия»)
const MINOR = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version.split('.').slice(0, 2).join('.')
const VERSION = `${MINOR}.${execSync('git rev-list --count HEAD').toString().trim()}`

// файлы из build/ под именем с хешем: src → имя в сборке
function assets(files: Record<string, string>): Plugin {
  return {
    name: 'satzbau-assets',
    generateBundle() {
      for (const [src, name] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: name, source: readFileSync(src) })
    },
  }
}

// тесты и dev без собранных пакетов — размер 0
const sizeOf = (f: string) => (existsSync(f) ? statSync(f).size : 0)
let media = { letters: { path: '', size: 0 }, words: { path: '', size: 0 } }

// version.json — release.ts; пакет слов — не файл версии
function release(): Plugin {
  let out = ''
  return {
    name: 'satzbau-release',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir)
    },
    closeBundle() {
      writeFileSync(join(out, 'version.json'), JSON.stringify(manifest(out, VERSION, [media.words.path])))
    },
  }
}

export default defineConfig(({ command }) => {
  const named = (src: string, name: string, ext: string) => (command === 'build' ? `${name}.${hash(readFileSync(src))}.${ext}` : src)
  const DB = named(SRC, 'build/satzbau', 'sqlite.gz')
  media = {
    letters: { path: named(PACKS.letters, 'media/letters', 'bin'), size: sizeOf(PACKS.letters) },
    words: { path: named(PACKS.words, 'media/words', 'bin'), size: sizeOf(PACKS.words) },
  }
  return {
    base: '/satzbau/',
    define: { __VERSION__: JSON.stringify(VERSION), __DB__: JSON.stringify(DB), __MEDIA__: JSON.stringify(media) },
    plugins: [react(), assets({ [SRC]: DB, [PACKS.letters]: media.letters.path, [PACKS.words]: media.words.path }), release()],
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
