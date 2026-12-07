// Вопросы подач без слова на экране (docs/app.md, «Подача»): перевод (ru) и слово на слух (listen).
import { type ReactNode, useEffect } from 'react'
import { say, stop } from '../speech.ts'
import { Speaker } from './Say.tsx'

// перевод целиком — вопрос: обычным шрифтом, крупно
export function RuPrompt({ ru }: { ru: string }) {
  return (
    <>
      <div className="art-line" />
      <div className="lemma meaning">{ru}</div>
    </>
  )
}

// слово звучит само при показе, «ещё раз» — снова; на экране его нет. icon — кнопка большим значком, под ней children
// (у алфавита — слово с пропуском)
export function ListenPrompt({ text, icon, children }: { text: string; icon?: boolean; children?: ReactNode }) {
  // со следующего такта: StrictMode монтирует дважды, а speak, отменённый сразу, браузер иногда всё же договаривает
  useEffect(() => {
    const t = setTimeout(() => say(text))
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [text])
  const again = (e: React.MouseEvent<HTMLButtonElement>) => (e.currentTarget.blur(), say(text))
  return (
    <>
      <div className="art-line" />
      {icon ? (
        <button className="say-big" aria-label="послушать ещё раз" onClick={again}>
          <Speaker />
        </button>
      ) : (
        <button className="again" onClick={again}>
          ещё раз
        </button>
      )}
      {children}
    </>
  )
}
