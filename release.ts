// version.json сборки (docs/app.md, «Обновление»): версия и все файлы dist — путь, размер, хеш (SHA-256, 16 знаков).
// По нему приложение проверяет обновление и сверяет каждый скачанный файл. sw.js в списке нет: его проверяет сам
// браузер, и он одинаков во всех версиях; скрытых файлов — тоже; skip — файлы вне версии (пакет записей слов).
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

export const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex').slice(0, 16)

const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))

export function manifest(dir: string, version: string, skip: string[] = []) {
  const files = walk(dir)
    .map((f) => relative(dir, f).split('\\').join('/'))
    .filter((p) => p !== 'sw.js' && p !== 'version.json' && !skip.includes(p))
    .sort()
    .map((path) => {
      const b = readFileSync(join(dir, path))
      return { path, size: b.length, hash: hash(b) }
    })
  return { version, files }
}
