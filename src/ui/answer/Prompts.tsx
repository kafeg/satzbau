// Вопросы подач без слова на экране (docs/app.md, «Подача»): перевод (ru) и слово на слух (listen).
import { useEffect } from 'react'
import { say, stop } from '../speech.ts'

// перевод целиком — вопрос: обычным шрифтом, крупно
export function RuPrompt({ ru }: { ru: string }) {
  return (
    <>
      <div className="art-line" />
      <div className="lemma meaning">{ru}</div>
    </>
  )
}

// слово звучит само при показе, «ещё раз» — снова; на экране его нет
export function ListenPrompt({ text }: { text: string }) {
  useEffect(() => {
    say(text)
    return () => void stop()
  }, [text])
  return (
    <>
      <div className="art-line" />
      <button className="again" onClick={(e) => (e.currentTarget.blur(), say(text))}>
        ещё раз
      </button>
    </>
  )
}
