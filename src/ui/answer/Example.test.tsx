import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { Data } from '../../store/db.ts'
import { Example } from './Example.tsx'

const data = (ex: ReturnType<Data['example']>) => ({ example: () => ex }) as unknown as Data

test('пример: выделено слово, у отделяемого — и приставка после него, а не такая же раньше', () => {
  const html = renderToStaticMarkup(
    <Example data={data({ de: 'Auf dem Land steht er früh auf.', tr: 'В деревне он встаёт рано.', word: 'steht', nth: 0, also: { text: 'auf', nth: 0 } })} wordId="v:aufstehen" morph={[]} part="auf" mark="v" />,
  )
  expect(html).toContain('Auf dem Land <mark class="v">steht</mark> er früh <mark class="v">auf</mark>.')
})

test('пример без приставки — одно выделение', () => {
  const html = renderToStaticMarkup(<Example data={data({ de: 'Fährst du Auto?', tr: 'Ты водишь машину?', word: 'Fährst', nth: 0 })} wordId="v:fahren" morph={[]} mark="v" />)
  expect(html.match(/<mark/g)).toHaveLength(1)
})
