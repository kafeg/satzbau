# Упражнение «aber или sondern»: союз после запятой

Шестое упражнение на клетки правила (`docs/app.md`, «Карточка и элемент»), раздел «Фразы»: знакомство с клеткой, потом
фраза, где пропуск — союз после запятой («Das ist kein Schwein, ___ ein Affe.»), и две кнопки: aber, sondern. Код:
`src/core/exercises/sondern.ts` (общее — `src/core/cell.ts`), экран — `src/ui/exercises/Sondern.tsx` (общее —
`src/ui/answer/Cell.tsx`), данные — `cells/sondern.yaml` и `tools/lib/cells_sondern.py` (общий отбор — `tools/lib/cells.py`).
`id`: `sondern`.

## Что спрашиваем
**Ответ — союз из фразы** (`Frame.right`), кнопки — всегда aber, sondern в этом порядке (`Frame.buttons`). Чтобы
ответить, надо увидеть, есть ли перед пропуском отрицание и встаёт ли второе вместо отрицаемого.

## Клетки и источники
| клетка | что перед пропуском | пример |
|---|---|---|
| `sondern-neg` | отрицание (nicht, kein, nie, nichts, niemand): второе — вместо отрицаемого; nicht nur …, sondern auch | nicht schwarz, sondern grün; kein Land, sondern ein Kontinent |
| `sondern-aber` | отрицания нет: sondern без него не бывает | Traurig, aber wahr |

Источники — de.wikipedia «Konjunktion (Wortart)» (раздел «aber, sondern»: sondern — только после отрицательной части,
иначе aber; «nicht nur – sondern auch» в таблице «Bedeutungstypen»), de.wiktionary «sondern» (Gegensatz nach einem
negierten Satzteil) и en.wiktionary «sondern» (with a negative in the preceding clause); строки проверяет
`tools/check_sources.py`. Доля правила на разметке фраз — 287 из 288: sondern после отрицания, без отрицания — aber;
слабее 75 % — ошибка `verify.py`.

## Какие фразы годятся (`tools/lib/cells_sondern.py`)
- союз — токен CCONJ (aber-частица «Das ist aber schön» — ADV, не берём), прямо после запятой;
- sondern — с отрицанием раньше во фразе; решающее — от отрицания до запятой («kein Land»), у отрицания последним —
  вся часть до запятой («Existiere nicht»);
- aber — без отрицания раньше во фразе; решающее — часть фразы до запятой;
- общее (`tools/lib/cells.py`): перевод есть, до 10 слов, все существительные и глаголы привязаны к словам курса. aber и
  sondern — сами слова курса (`docs/data-model.md`, «Союз и вопросительное слово»): клетка появляется, когда союз
  прошёл «Слова» и три её фразы — из пройденных слов (`READY`).

Рамок 118: sondern — 25 (из них nicht nur … sondern auch — 4), aber — 93. sondern во фразах базы редок (61 токен).

## Экран
- **Знакомство:** крупно «sondern» или «aber», правило строкой, пары «nicht schwarz → nicht schwarz, sondern grün», «nicht nur → nicht nur …, sondern auch»,
  фразы — разные отрицания (nicht, kein, nicht nur).
- **Вопрос:** фраза с пропуском; кнопки aber, sondern; перевода нет: «а» и «но» в нём выдали бы ответ.
- **После ответа:** в пропуске верный союз или нажатый; подчёркнуто решающее; правило строкой («kein Land —
  отрицание, второе встаёт вместо него: sondern») и перевод.

## Не сейчас
- **aber после отрицания** («Das Haus ist nicht groß, aber gemütlich»): выбор по смыслу — заменяет ли второе
  отрицаемое; по форме фразы его не проверить, такие фразы (21 токен) не берём.
- aber в начале фразы («Aber er hatte Glück.») и в середине части («handelt aber schnell»): sondern так не стоит,
  выбора нет.
- doch, denn, oder — свои шаги.
