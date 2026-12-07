// «Настройки» (docs/app.md, «Настройки»): то, что ставят редко, и всё про данные на устройстве. Значения — ui/prefs.ts;
// ядро получает их параметрами. На компьютере — две колонки.
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { SCHEMES, SPEC, type Scheme, VARIES } from '../core/settings.ts'
import { type Prefs, prefs, setPref, usePrefs } from './prefs.ts'
import { current, dropRecords, getRecords, onVoices, speaks, useRecords, voices } from './speech.ts'
import { WORDS } from '../store/media.ts'
import { mb } from '../core/text.ts'
import { Dot } from './Nav.tsx'
import type { Update } from './update.ts'

const SCHEME: Record<Scheme, string> = { auto: 'авто', light: 'светлая', dark: 'тёмная' }
// что сказать о проверке; ready и installing — свои строки, failed — своя причина
const CHECK: Partial<Record<Update['k'], string>> = {
  checking: 'проверяю…',
  latest: 'это последняя версия',
}
// подсказки клавиш — только там, где есть мышь и клавиатура
const desktop = matchMedia('(hover: hover) and (pointer: fine)').matches

type Props = {
  attribution: string
  // авторы записей носителей и лицензии (meta.audio базы)
  audio: string
  answers: number
  stored: boolean
  notice: string | null
  update: Update
  onCheck: () => void
  onUpdate: () => void
  onExport: () => void
  onImport: (f: File) => void
  onReset: () => void
  onBack: () => void
}

function Row({ t, s, children, danger }: { t: ReactNode; s?: ReactNode; children?: ReactNode; danger?: boolean }) {
  return (
    <div className="srow">
      <span className="sl">
        <span className={`t ${danger ? 'danger' : ''}`}>{t}</span>
        {s && <span className="s">{s}</span>}
      </span>
      {children}
    </div>
  )
}

// строка-кнопка: вся строка нажимается, справа — стрелка
function Go({ t, s, onClick, danger, dot }: { t: ReactNode; s?: ReactNode; onClick: () => void; danger?: boolean; dot?: boolean }) {
  return (
    <button className="srow go" onClick={onClick}>
      <span className="sl">
        <span className={`t ${danger ? 'danger' : ''}`}>
          {t}
          {dot && <Dot on />}
        </span>
        {s && <span className="s">{s}</span>}
      </span>
      {!danger && (
        <span className="chev" aria-hidden>
          ›
        </span>
      )}
    </button>
  )
}

function Seg<T extends string | number>({ label, xs, on, show, set }: { label: string; xs: readonly T[]; on: T; show?: (x: T) => string; set: (x: T) => void }) {
  return (
    <span className="seg" role="radiogroup" aria-label={label}>
      {xs.map((x) => (
        <button key={x} role="radio" aria-checked={x === on} className={x === on ? 'on' : ''} onClick={() => set(x)}>
          {show ? show(x) : x}
        </button>
      ))}
    </span>
  )
}

function Switch({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return <button className={`sw ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} />
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <div className="section">{title}</div>
      <div className="grp">{children}</div>
    </section>
  )
}

// немецкие голоса устройства; Chrome отдаёт их не сразу
function useVoices(): SpeechSynthesisVoice[] {
  const [xs, setXs] = useState(voices)
  useEffect(() => onVoices(() => setXs(voices())), [])
  return xs
}

function Lesson({ p }: { p: Prefs }) {
  const vary = (h: (typeof VARIES)[number], on: boolean) => {
    const now = prefs().vary.filter((x) => x !== h)
    setPref('vary', on ? [...now, h] : now)
  }
  return (
    <Group title="Занятие">
      <Row t="Новых в день" s="предел; в урок — 1–3 из 10, по числу повторов">
        <Seg label="Новых в день" xs={SPEC.perDay.xs} on={p.perDay} set={(x) => setPref('perDay', x)} />
      </Row>
      <Row t="Карточек в уроке">
        <Seg label="Карточек в уроке" xs={SPEC.size.xs} on={p.size} set={(x) => setPref('size', x)} />
      </Row>
      <Row t="Повтор фразой с пропуском" s="вставить слово во фразу: «___ Tisch ist neu»">
        <Switch label="Повтор фразой с пропуском" on={p.vary.includes('phrase')} set={(on) => vary('phrase', on)} />
      </Row>
      <Row t="Повтор несколькими сразу" s="артикли шести слов одной карточкой, у глагола — все лица">
        <Switch label="Повтор несколькими сразу" on={p.vary.includes('board')} set={(on) => vary('board', on)} />
      </Row>
      <Row t="Повтор письмом" s="написать форму самому: «du …?» — fährst">
        <Switch label="Повтор письмом" on={p.write} set={(on) => setPref('write', on)} />
      </Row>
      <Row t="Повтор голосом" s="сказать форму вслух: «du …?» — fährst">
        <Switch label="Повтор голосом" on={p.speak} set={(on) => setPref('speak', on)} />
      </Row>
    </Group>
  )
}

// пакет записей слов (docs/app.md, «Озвучка»): скачать, отменить, обновить, удалить; буквы — уже в приложении
function Records() {
  const r = useRecords()
  const [got, setGot] = useState<number | null>(null)
  const [fail, setFail] = useState(false)
  const stop = useRef<AbortController | null>(null)
  if (WORDS === 0) return null
  const size = `${mb(WORDS)} МБ`
  const get = () => {
    stop.current = new AbortController()
    setGot(0)
    setFail(false)
    getRecords((n) => setGot(n), stop.current.signal)
      .catch(() => setFail(!stop.current?.signal.aborted))
      .finally(() => setGot(null))
  }
  if (got !== null) return <Go t="Записи слов скачиваются" s={`${mb(got)} из ${size} · нажми, чтобы отменить`} onClick={() => stop.current?.abort()} />
  if (r === 'ok')
    return (
      <>
        <Row t="Записи слов" s={`скачаны, ${size}: носители, Викисклад; где записи нет — голос устройства`} />
        <Go t="Удалить записи слов" s="звучать будет голос устройства; скачать можно снова" danger onClick={() => void dropRecords()} />
      </>
    )
  return (
    <Go
      t={r === 'old' ? 'Обновить записи слов' : 'Скачать записи слов'}
      s={fail ? 'не скачалось — нет сети? нажми, чтобы повторить' : r === 'old' ? `есть новые записи, ${size}; пока звучат прежние` : `слова голосом носителей, ${size}; названия букв — уже в приложении`}
      dot={r === 'old'}
      onClick={get}
    />
  )
}

function Sound({ p }: { p: Prefs }) {
  const de = useVoices()
  const now = current()
  return (
    <Group title="Звук и голос">
      <Row t="Кнопка «послушать»" s={speaks && de.length > 0 ? 'после ответа' : 'на этом устройстве нет немецкого голоса'}>
        <Switch label="Кнопка «послушать»" on={p.say} set={(on) => setPref('say', on)} />
      </Row>
      <Records />
      {de.length > 0 && (
        <label className="srow">
          <span className="sl">
            <span className="t">Голос</span>
            <span className="s">немецкий голос этого устройства — где нет записи</span>
          </span>
          {/* свой значок вместо системной стрелки: та же «›», что у строк, повёрнутая вниз */}
          <span className="pick">
            <select value={de.some((v) => v.name === p.voice) ? p.voice : ''} onChange={(e) => setPref('voice', e.target.value)}>
              <option value="">{`авто${!p.voice && now ? `: ${now.name}` : ''}`}</option>
              {de.map((v) => (
                <option key={v.voiceURI} value={v.name}>
                  {v.lang.replace('_', '-') === 'de-DE' ? v.name : `${v.name} · ${v.lang}`}
                </option>
              ))}
            </select>
            <span className="chev" aria-hidden>
              ›
            </span>
          </span>
        </label>
      )}
    </Group>
  )
}

function Look({ p }: { p: Prefs }) {
  return (
    <Group title="Вид">
      <Row t="Тема">
        <Seg label="Тема" xs={SCHEMES} on={p.scheme} show={(x) => SCHEME[x]} set={(x) => setPref('scheme', x)} />
      </Row>
      {desktop && (
        <Row t="Подсказки клавиш" s="1, 2, 3 на кнопках ответа">
          <Switch label="Подсказки клавиш" on={p.keys} set={(on) => setPref('keys', on)} />
        </Row>
      )}
    </Group>
  )
}

function Device({ answers, stored, notice, onExport, onImport, onReset }: Pick<Props, 'answers' | 'stored' | 'notice' | 'onExport' | 'onImport' | 'onReset'>) {
  const file = useRef<HTMLInputElement>(null)
  // сброс — со вторым подтверждением прямо в строке
  const [sure, setSure] = useState(false)
  return (
    <Group title="Прогресс на этом устройстве">
      {!stored && <p className="notice srow">⚠ Хранилище недоступно: прогресс этой сессии не сохранится.</p>}
      <Go t="Сохранить в файл" s="прогресс живёт только здесь — файл страхует" onClick={onExport} />
      <Go t="Загрузить из файла" s="заменит прогресс на этом устройстве" onClick={() => file.current?.click()} />
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onImport(f)
        }}
      />
      {sure ? (
        <div className="srow sure">
          <span className="sl">
            <span className="t danger">Сбросить весь прогресс?</span>
            <span className="s">
              ответов на этом устройстве: {answers} — удалятся без возврата; сначала можно сохранить их в файл
            </span>
          </span>
          <span className="btnrow">
            <button className="btn2" onClick={() => setSure(false)}>
              Отмена
            </button>
            <button
              className="btn2 danger"
              onClick={() => {
                setSure(false)
                onReset()
              }}
            >
              Сбросить
            </button>
          </span>
        </div>
      ) : (
        <Go t="Сбросить прогресс" s="спросит ещё раз" danger onClick={() => setSure(true)} />
      )}
      {notice && <p className="notice srow">{notice}</p>}
    </Group>
  )
}

function About({ attribution, audio, update, onCheck, onUpdate, p }: Pick<Props, 'attribution' | 'audio' | 'update' | 'onCheck' | 'onUpdate'> & { p: Prefs }) {
  return (
    <Group title="О приложении">
      <Row t="Версия" s={update.k === 'ready' ? `${__VERSION__} · есть новая ${update.remote.version}` : __VERSION__} />
      {update.k === 'ready' && (
        <Go
          t={`Обновить до ${update.remote.version}`}
          s={`скачать примерно ${mb(Math.max(update.bytes, 1e5))} МБ и перезапустить; без сети работает и эта версия`}
          dot
          onClick={onUpdate}
        />
      )}
      <Go t="Проверить обновления" s={update.k === 'failed' ? update.why : CHECK[update.k]} onClick={onCheck} />
      <Row t="Проверять обновления" s="раз в сутки узнавать, есть ли новая версия; скачивание — только по кнопке">
        <Switch label="Проверять обновления" on={p.autoCheck} set={(on) => setPref('autoCheck', on)} />
      </Row>
      <details className="srow lic">
        <summary>
          <span className="sl">
            <span className="t">Источники и лицензии</span>
            <span className="s">Викисловари, Tatoeba, FreeDict, LanguageTool, Викисклад</span>
          </span>
          <span className="chev" aria-hidden>
            ›
          </span>
        </summary>
        <p>Данные: {attribution}.</p>
        {audio && (
          <p>
            Записи носителей — Викисклад (Wikimedia Commons), авторы: {audio}. Записи обрезаны по тишине и сжаты; список
            файлов с авторами — evidence/audio.jsonl в репозитории.
          </p>
        )}
        <p>
          Данные изменены: слова отобраны и сверены между словарями, фразы размечены, к ним добавлены переводы; часть переводов и
          примеров, которых нет в словарях и Tatoeba, сделана LLM.
        </p>
        <p>
          База приложения — под{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ru" target="_blank" rel="noreferrer">
            CC BY-SA 4.0
          </a>
          : <a href={__DB__}>скачать базу</a> (SQLite, gzip). Исходные данные, сборка и код (MIT) —{' '}
          <a href="https://github.com/kafeg/satzbau" target="_blank" rel="noreferrer">
            github.com/kafeg/satzbau
          </a>
          .
        </p>
        <p>Приложение и данные даны «как есть», без гарантий: в данных возможны ошибки.</p>
      </details>
    </Group>
  )
}

export function Settings(props: Props) {
  const p = usePrefs()
  return (
    <main className="home settings with-bar">
      <header className="topbar">
        <button className="close wide" aria-label="Назад" onClick={props.onBack}>
          ‹
        </button>
        <h1>Настройки</h1>
      </header>
      <div className="cols">
        <div>
          <Lesson p={p} />
          <Sound p={p} />
          <Look p={p} />
        </div>
        <div>
          <Device {...props} />
          <About attribution={props.attribution} audio={props.audio} update={props.update} onCheck={props.onCheck} onUpdate={props.onUpdate} p={p} />
        </div>
      </div>
    </main>
  )
}
