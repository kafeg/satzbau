# Упражнение «Perfekt»: haben или sein и Partizip II

Глагол — его Perfekt: вспомогательный (haben или sein) и Partizip II. Данные — `words` (поля `pp`, `aux`; `docs/data-model.md`,
«Глагол») и `tokens` базы; урок, повторы и журнал — общие (`docs/app.md`). Код: `src/core/exercises/perf.ts`, экран —
`src/ui/exercises/Perf.tsx`. `id`: `perf`. Решения по виду — макет `research/satzbau/2026-12-03-perf` владельца.

## Карточка и вопрос
Карточка — глагол. Что спрашиваем, решает подача — вопрос показа (`Card.q`) выбирает `perf.ask` по ней:
- **кнопками — `aux`:** haben или sein. Partizip II кнопками не спросить: из настоящих форм глагола (gemacht, machte,
  macht, machen) на ge- одна — она и выдаёт ответ. Зато в строке вопроса Partizip II виден — первая встреча с ним.
- **письмом и голосом — `pp`:** без фразы — Perfekt целиком («hat gearbeitet»), во фразе — Partizip II в пропуске.

Подача без данных (нет фразы) откатывается на основную, и вопрос выбирается заново (`lesson.steps`). Повтор ошибки в
конце урока — основной подачей: строка и кнопки — от подачи, вопрос `pp` у кнопок спрашивает aux.

Ответ — `{aux, pp}`, неспрошенное — `null`; в журнал — `given`: «haben» (кнопками), «pp:hat gearbeitet» (письмом).

## Какие глаголы
Глаголы курса с Partizip II и `aux`, не модальные (ich = er: Ersatzinfinitiv «hat … machen können» — другая тема) и без
`perf` в `skip`. Partizip II, равный инфинитиву (sehen, hören, lassen: Ersatzinfinitiv), — не ответ. Новых нет: карточка
есть у глагола, прошедшего «Слова» (`docs/app.md`, «Вход»). Раздел главной — «Глаголы».

**Два aux** (fahren: sein и haben; A1 — 22): без фразы верен любой — оба в данных, как fahr и fahre у Imperativ; основной
— первый, его порядок — по фразам с Perfekt (`tools/main_forms.py`). Во фразе верен основной: фраза для пропуска aux
отобрана с ним.

## Экран
- **Карточка:** глагол, перевод, строка вопроса крупно — лицо er (форма словаря), у безличного (`Verb.asked`) — es:
  кнопками «er ___ gemacht.» (у отделяемого приставка подчёркнута: «er ___ <u>auf</u>gestanden.»), письмом и голосом
  «er ___ ___.»; у возвратного — «er ___ sich ___.». После ответа в пропусках верный ответ (выбранный, если он верен: hat у
  fahren).
- **Варианты** — hat и ist, всегда в этом порядке: одни на все глаголы, место кнопки ответа не выдаёт (как у рода).
  Во фразе — форма из пропуска и та же форма другого глагола: sind / haben, bin / habe; лицо угадывать не нужно.
- **Разбор:** заметка — при ошибке какая часть неверна («У gehen — ist: er ist gegangen», письмом «gegangen — верно; у
  gehen — ist», «ist — верно; Partizip II — gegangen»); у двух aux без фразы — «У fahren — и ist, и hat. Основное: er ist
  gefahren» → правила (ниже) → пример: фраза с Perfekt, выделены aux и Partizip II (с основным aux первыми) → таблица
  последней: Präsens и Perfekt формы er («er steht auf», «er ist aufgestanden»; у двух aux — «er ist · hat gefahren»),
  Perfekt выделен.
- **Правила** (`rules/perf.yaml`, `docs/rules.md`): три подсказки — `perf:aux`, `perf:pp`, `perf:ge`. Основная — по
  вопросу, под ней остальные (`Facts.more`): у вопроса aux — Partizip II и ge, у вопроса pp — ge и haben (во фразе aux уже
  стоит — без него). Строку haben показываем только у глагола с haben: у gehen она неверна, а sein по правилу не объяснить
  (значения «движение или смена состояния» в данных нет). Доля — по глаголам `dewikt`:
  | правило | строка | доля |
  |---|---|---|
  | `aux-haben` | большинство глаголов → haben | 87,5 % |
  | `pp-weak` | слабый → ge + форма er (er macht → gemacht, er arbeitet → gearbeitet; без ge — правило ge) | 97,4 % |
  | `pp-strong` | сильный → на -en, гласную учат | 98,2 % |
  | `pp-noge` | be-, ver-, er-… и -ieren → без ge | 99,6 % |
  | `pp-sep` | отделяемая приставка → перед ge | 98,8 % |
  Класс — по Präteritum (основа + te — слабый, без -te — сильный, смешанный — без правила класса). Неотделяемая
  приставка — be-, emp-, ent-, er-, ge-, miss-, ver-, zer- с гласной в основе после неё (bellen, beten, erben — не
  приставка) и durch-, über-, um-… у глагола без отделяемой; -ieren — с гласной до суффикса (frieren — нет).
  Отделяемая перед такой основой (anerkennen, aussortieren) — правило «без ge».
- **Итог урока:** «er ist gegangen».
- **«Послушать»** — «er hat gemacht» (ответ, если он верен); во фразе — фраза.

## Подачи
`word`, `phrase`, `word+write`, `phrase+write`, `word+speak`, `phrase+speak`; «все лица» нет — это было бы спряжение haben и
sein. Доли подач на прогоне 120 дней — `docs/app.md`, «Подача».
- **письмом и голосом без фразы:** Perfekt целиком: «hat gearbeitet», у возвратного и «hat sich gefreut»; голосом можно
  сказать и подлежащее («er ist gegangen»). Первое слово — aux по форме er (hat, ist); другое — ответ неверен.
- **«во фразе»:** фраза с Perfekt этого глагола (`tools/lib/clozes.py`, `perfekt`): одна форма haben или sein в Präsens
  (Ind) и Partizip II глагола, глагол во фразе один раз; в главном предложении Partizip II последний, в придаточном aux
  сразу после него; без werden (пассив, будущее), без инфинитива и другого причастия; **aux фразы — из `aux` глагола**:
  «ist geöffnet» у глагола с haben — состояние (Zustandspassiv), не Perfekt. Кнопками — пропуск на aux (`perf:aux`, только
  основной aux), Partizip II подчёркнут; письмом и голосом — пропуск на Partizip II (`perf:pp`, только основной), какой
  глагол — под фразой. Фраза есть у 241 из 267 глаголов A1 (своя очередь Perfekt в отборе фраз, `docs/data-model.md`).

## Чего нет
Präteritum (в цепочке курса его нет), Plusquamperfekt, пассив, Perfekt модальных (Ersatzinfinitiv), порядок слов в Perfekt
(собрать фразу), правило sein по значению — пока в данных нет значения (движение, смена состояния).
