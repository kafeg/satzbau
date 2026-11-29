import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { manifest } from './release.ts'

test('version.json: все файлы сборки, кроме sw.js, version.json и скрытых; размер и хеш по байтам', () => {
  const d = mkdtempSync(join(tmpdir(), 'satzbau-'))
  mkdirSync(join(d, 'assets'))
  mkdirSync(join(d, 'build'))
  const put = (p: string, s: string) => writeFileSync(join(d, p), s)
  put('index.html', '<html>')
  put('assets/index-x.js', 'js')
  put('build/satzbau.ab.sqlite.gz', 'db')
  put('sw.js', 'sw')
  put('version.json', '{}')
  put('.DS_Store', '')
  const m = manifest(d, '0.2.9')
  expect(m.version).toBe('0.2.9')
  expect(m.files.map((f) => f.path)).toEqual(['assets/index-x.js', 'build/satzbau.ab.sqlite.gz', 'index.html'])
  const html = m.files.find((f) => f.path === 'index.html')!
  expect(html).toEqual({ path: 'index.html', size: 6, hash: createHash('sha256').update('<html>').digest('hex').slice(0, 16) })
})
