#!/usr/bin/env python3
"""База приложения build/satzbau.sqlite из words/, themes/, sentences/, letters/, cells/, numbers/ и course/. Пересобирается целиком.

  python3 -I tools/build.py

Нужен только PyYAML: источники из data/raw не читаются, поэтому скрипт работает и в CI.
"""
import glob, gzip, json, os, re, shutil, sqlite3, sys
from urllib.parse import urlparse

import yaml

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import cells, clozes, examples, hints, letters, media, nums, past, translations, wordfiles  # noqa: E402
from course import items as module_items, load as load_course, refs as module_refs  # noqa: E402
from checks.verbs import verb_class  # noqa: E402
from parts import PARTS  # noqa: E402
from verb_facts import verb_facts  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'build', 'satzbau.sqlite')
# колонки words: общие, потом колонки частей речи (Pos.columns, в порядке parts.PARTS), потом общие
HEAD = ['id TEXT PRIMARY KEY', 'pos TEXT NOT NULL', 'lemma TEXT NOT NULL', 'sense TEXT']
# выводы сборки, не поля words/: refl и asked — по фразам (tools/lib/verb_facts.py), vclass — класс глагола по формам,
# preterite — Präteritum спрашиваем (tools/lib/past.py); ipa — первая транскрипция dewikt, иначе enwikt (evidence/ipa.jsonl)
TAIL = ['ru TEXT', 'ru_llm INTEGER NOT NULL', 'en TEXT', 'en_llm INTEGER NOT NULL', 'freq INTEGER', 'level TEXT',
        'skip TEXT NOT NULL', 'refl INTEGER', 'asked TEXT', 'vclass TEXT', 'preterite INTEGER', 'ipa TEXT']
COLUMNS = {c: k for p in PARTS for c, k in p.columns.items()}

SCHEMA = '''
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE words (%s);
CREATE TABLE sentences (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, de TEXT NOT NULL,
  ru TEXT, ru_by TEXT, en TEXT, en_by TEXT, len INTEGER NOT NULL);
CREATE TABLE morphs (n INTEGER PRIMARY KEY, upos TEXT NOT NULL, morph TEXT NOT NULL, UNIQUE (upos, morph));
-- lemma — NULL, если совпадает с текстом токена
CREATE TABLE tokens (sentence INTEGER NOT NULL, i INTEGER NOT NULL, text TEXT NOT NULL, lemma TEXT,
  morph INTEGER NOT NULL, word_id TEXT, PRIMARY KEY (sentence, i)) WITHOUT ROWID;
CREATE INDEX tokens_word ON tokens (word_id) WHERE word_id IS NOT NULL;
CREATE TABLE themes (id TEXT PRIMARY KEY, title TEXT NOT NULL, n INTEGER NOT NULL);
CREATE TABLE theme_words (theme TEXT NOT NULL, i INTEGER NOT NULL, word_id TEXT NOT NULL, PRIMARY KEY (theme, i));
CREATE INDEX theme_words_word ON theme_words (word_id);
-- правила (rules/, docs/rules.md): n и ok — сколько слов словаря правило касается и у скольких верно
-- field и value — что правило утверждает о слове: gender = f; value head — «как у последней части»
CREATE TABLE rules (id TEXT PRIMARY KEY, field TEXT NOT NULL, value TEXT NOT NULL, text TEXT NOT NULL,
  n INTEGER NOT NULL, ok INTEGER NOT NULL, sources TEXT NOT NULL);
-- подсказка по полю слова: правило, верно ли оно для слова (иначе — исключение), последняя часть сложного
CREATE TABLE hints (word_id TEXT NOT NULL, field TEXT NOT NULL, rule_id TEXT NOT NULL, ok INTEGER NOT NULL,
  head TEXT, PRIMARY KEY (word_id, field)) WITHOUT ROWID;
-- фраза для подачи «во фразе» (tools/lib/clozes.py): поле слова, фраза, номер токена-пропуска и второй части рамки
-- (приставка отделяемого, инфинитив модального — подчёркнута) или NULL
CREATE TABLE clozes (word_id TEXT NOT NULL, field TEXT NOT NULL, sentence INTEGER NOT NULL, gap INTEGER NOT NULL,
  part INTEGER, PRIMARY KEY (word_id, field)) WITHOUT ROWID;
-- пример в разборе (tools/lib/examples.py): поле (sg, pl, pres:2s), фраза, токен слова и отделяемой приставки
CREATE TABLE examples (word_id TEXT NOT NULL, field TEXT NOT NULL, sentence INTEGER NOT NULL, i INTEGER NOT NULL,
  also INTEGER, PRIMARY KEY (word_id, field)) WITHOUT ROWID;
-- алфавит (tools/lib/letters.py): n — порядок новых; cond — условие звука на экране; near, similar — варианты ответа;
-- words — слова курса со звуком на месте: [{id, de, g, ru, at, len}]; total и ok — доля правила звука
CREATE TABLE letters (id TEXT PRIMARY KEY, n INTEGER NOT NULL, glyph TEXT, name TEXT, name_ipa TEXT, sound TEXT,
  ipa TEXT, graph TEXT, cond TEXT, near TEXT NOT NULL, similar TEXT NOT NULL, words TEXT NOT NULL,
  total INTEGER NOT NULL, ok INTEGER NOT NULL, sources TEXT NOT NULL);
-- клетки правила (cells/, tools/lib/cells.py): n — порядок новых; title — крупно на знакомстве; answer — ответ (kein,
-- nicht; nom, acc — какая из пары форм рамки); text и pairs — знакомство; why — варианты правила строкой в разборе
-- (JSON), {} — решающее во фразе, *…* — жирным
CREATE TABLE cells (id TEXT PRIMARY KEY, n INTEGER NOT NULL, rule TEXT NOT NULL, title TEXT NOT NULL, answer TEXT NOT NULL,
  text TEXT NOT NULL, pairs TEXT NOT NULL, why TEXT NOT NULL, sources TEXT NOT NULL);
-- рамка клетки — фраза курса: пропуск и решающее — начало и длина в тексте; words — слова курса во фразе; buttons —
-- кнопки рамки (Nominativ, Akkusativ; mein, meine), NULL — кнопки правила; right — верная кнопка рамки (окончание,
-- форма), NULL — по клетке; why — вариант правила строкой; i — порядок, первые cells.SHOWN — на знакомстве
CREATE TABLE frames (cell TEXT NOT NULL, i INTEGER NOT NULL, sentence INTEGER NOT NULL, gap_at INTEGER NOT NULL,
  gap_len INTEGER NOT NULL, mark_at INTEGER NOT NULL, mark_len INTEGER NOT NULL, words TEXT NOT NULL, buttons TEXT,
  right TEXT, why INTEGER NOT NULL, PRIMARY KEY (cell, i)) WITHOUT ROWID;
-- числа (numbers/, tools/lib/nums.py): ступень правила сложения; n — порядок новых; text — правило на знакомстве; shown —
-- числа знакомства; words — числа ступени и написания [[47, ["siebenundvierzig"]]], первое — основное
-- курс (tools/lib/course.py, docs/course.md): n — порядок модулей; items — элементы по порядку (буквы раскрыты), opens —
-- id упражнений; dialog и sections — сцены и разделы как в course/, источники — ссылками для экрана (refs); steps — части,
-- read — разделы «Почитать»
CREATE TABLE modules (id TEXT PRIMARY KEY, n INTEGER NOT NULL, title TEXT NOT NULL, goal TEXT NOT NULL, items TEXT NOT NULL,
  opens TEXT NOT NULL, dialog TEXT NOT NULL, sections TEXT NOT NULL, steps TEXT NOT NULL,
  read TEXT NOT NULL);
-- готовые фразы модулей (docs/course.md): элемент t:<id Tatoeba>, n — порядок по курсу; de и ru — текст и прямой перевод
CREATE TABLE phrases (id TEXT PRIMARY KEY, n INTEGER NOT NULL, de TEXT NOT NULL, ru TEXT NOT NULL, ipa TEXT);
CREATE TABLE numbers (id TEXT PRIMARY KEY, n INTEGER NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
  shown TEXT NOT NULL, words TEXT NOT NULL, sources TEXT NOT NULL);
''' % ', '.join(HEAD + [f'{c} {"INTEGER" if k == "bool" else "TEXT"}' for c, k in COLUMNS.items()] + TAIL)


def section_title(at):
    """Раздел без вики-разметки: «Der ''n''-Plural» → «Der n-Plural», «-chen ({{Sprache|Deutsch}})» → «-chen»."""
    return re.sub(r'\s*\(\s*\)', '', re.sub(r"\{\{[^}]*\}\}|''", '', at)).strip()


NAMES = {'dewikt': 'немецкий Викисловарь', 'enwikt': 'английский Викисловарь', 'ruwikt': 'русский Викисловарь',
         'freedict': 'FreeDict', 'freq': 'FrequencyWords', 'tatoeba': 'Tatoeba',
         'ltdict': 'LanguageTool german-pos-dict (Morphy, korrekturen.de)'}
HOSTS = {'wikipedia': 'Википедия', 'wikibooks': 'Викиучебник', 'wiktionary': 'Викисловарь', 'wikivoyage': 'Викигид', 'wikimedia': 'Викисклад'}


def attribution():
    """«немецкий Викисловарь, … (CC BY-SA); Tatoeba (CC BY 2.0 FR)» — по sources.lock и rules/sources.yaml."""
    lock = json.load(open(os.path.join(ROOT, 'sources.lock'), encoding='utf-8'))
    rules = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    pairs = [(NAMES[k.split('_')[0]], v['license']) for k, v in lock.items()]
    pairs += [(HOSTS[urlparse(v['url']).hostname.split('.')[1]], v['license']) for v in rules.values()]
    by, seen = {}, set()
    for name, lic in pairs:
        if name not in seen and not any(name in n for n in seen):
            seen.add(name)
            by.setdefault(lic, []).append(name)
    return '; '.join(f'{", ".join(ns)} ({lic})' for lic, ns in by.items())


def cell(pos, w, c):
    """Значение колонки части речи: JSON у списков, 0/1 у bool; поля нет — значение по умолчанию или NULL."""
    if c not in w:
        return pos.defaults.get(c) if c in pos.columns else None
    k = pos.columns[c]
    return json.dumps(w[c], ensure_ascii=False) if k == 'json' else int(w[c]) if k == 'bool' else w[c]


def words():
    for pos in PARTS:
        for w in wordfiles.load(pos.name):
            yield pos, w


def skip(pos, w, ev):
    """skip слова: решения из words/ и выводы сборки у слов курса (Pos.skips); решение главнее."""
    return {**(pos.skips(w, ev[pos.name].get(w['lemma'])) if w.get('level') else {}), **w.get('skip', {})}


def sentences():
    # Tatoeba, примеры Викисловаря, фразы LLM — один формат (docs/data-model.md, «Фраза»)
    for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', '*', '*.jsonl'))):
        if os.path.basename(os.path.dirname(p)) not in ('tatoeba', 'wikt', 'gen'):
            continue
        for line in open(p, encoding='utf-8'):
            yield json.loads(line)


def llm(w, lang):
    return int(str(w.get('decided', {}).get(lang, '')).startswith('llm:'))


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT + '.tmp'
    if os.path.exists(tmp):
        os.remove(tmp)
    db = sqlite3.connect(tmp)
    db.executescript(SCHEMA)
    # без версии и времени: база меняется только с данными, и service worker не качает её заново
    db.executemany('INSERT INTO meta VALUES (?, ?)', [
        ('license', 'CC BY-SA 4.0'), ('attribution', attribution()), ('audio', media.credits())])
    ids = set()
    rules, stats, heads, sources = hints.load()
    for r in rules:
        src = [{'url': sources[x['src']]['url'], 'at': section_title(x['at'])} for x in r['sources']]
        f, v = hints.field(r)
        db.execute('INSERT INTO rules VALUES (?,?,?,?,?,?,?)', (r['id'], f, v, hints.text(r),
                   stats[r['id']]['n'], stats[r['id']]['ok'], json.dumps(src, ensure_ascii=False)))
    n_hints = 0
    # free — слова курса, к которым токены фраз не привязаны (Pos.linked): их ищет во фразе сам поиск примера;
    # shown — все слова курса (пример есть и у Eltern, Leute), course — те, у кого ещё подсказки и фразы для пропуска
    course, verbs, freq, free, shown = {}, set(), {}, [], {}
    ev = {pos.name: wordfiles.evidence(pos.name) for pos in PARTS}
    ts = letters.transcriptions()
    ipas = {k: letters.shown(v) for k, v in ts.items()}
    for pos, w in words():
        ids.add(w['id'])
        freq[w['id']] = w.get('freq')
        verb = pos.db_pos() == 'verb'
        if verb:
            verbs |= clozes.verb_forms(w)
        if w.get('level'):
            shown[w['id']] = (pos.db_pos(), w)
        # подсказки правил и фразы для пропуска — у слов курса (у существительных — в ед. ч.)
        if w.get('level') and w.get('number', 'sg') == 'sg':
            course[w['id']] = (pos.db_pos(), w)
            if not pos.linked:
                free.append((pos.db_pos(), w))
            for name in hints.NAMES:
                h = hints.hint(w, name, rules, stats, heads)
                if h:
                    n_hints += 1
                    db.execute('INSERT INTO hints VALUES (?,?,?,?,?)', (w['id'], name, h['rule'], int(h['ok']), h['head']))
        vclass = ' '.join(sorted(verb_class(w['lemma'], w['pres'], w['past'][2], w['pp']))) if verb else None
        row = [w['id'], pos.db_pos(), w['lemma'], w.get('sense'), *(cell(pos, w, c) for c in COLUMNS),
               w['ru'], llm(w, 'ru'), w['en'], llm(w, 'en'), w['freq'], w['level'], json.dumps(skip(pos, w, ev), ensure_ascii=False),
               0 if verb else None, None, vclass, int(w['lemma'] in past.SPOKEN and bool(w['level'])) if verb else None,
               ipas.get(w['lemma'])]
        db.execute(f'INSERT INTO words VALUES ({",".join("?" * len(row))})', row)
    for p in sorted(glob.glob(os.path.join(ROOT, 'themes', '*.yaml'))):
        t = yaml.safe_load(open(p, encoding='utf-8'))
        db.execute('INSERT INTO themes VALUES (?,?,?)', (t['id'], t['title'], t['order']))
        for i, ref in enumerate(t['words']):
            if ref not in ids:
                sys.exit(f'тема {t["id"]}: {ref}, такого слова нет (сначала verify.py)')
            db.execute('INSERT INTO theme_words VALUES (?,?,?)', (t['id'], i, ref))
    n, morphs, gaps, exs = 0, {}, {}, {}
    # порог простоты фразы пропуска по уровню слова (clozes.limits)
    limit = clozes.limits(w for _, w in course.values())
    tatoeba, row_of = [], {}
    for s in sentences():
        n += 1
        row_of[s['id']] = n
        if s['id'].startswith('t:'):
            tatoeba.append(s)
        # пропуск по полю: каждое слово курса во фразе × строка таблицы clozes.GAPS своей части речи
        for pos, w in [*{t[4]: shown[t[4]] for t in s['tok'] if t[4] in shown}.values(), *free]:
            for field, (part, gap) in clozes.GAPS.items():
                g = gap(w, s, verbs) if part == pos and w['id'] in course else None
                key = (w['id'], field)
                if g is None:
                    continue
                # вторая часть рамки (приставка, инфинитив модального) — подчёркнута; у модального фразы с ней первыми
                sec = clozes.second(w, s['tok'], g) if part == 'verb' else None
                rk = clozes.rank(s, freq, w['id'], limit.get(w.get('level')), part == 'verb' and clozes.modal(w) and sec is None)
                if key not in gaps or rk < gaps[key][0]:
                    gaps[key] = (rk, n, g, sec)
            # пример по полю — так же, строка таблицы examples.EXAMPLES
            for field, (part, find) in examples.EXAMPLES.items():
                e = find(w, s, verbs) if part == pos else None
                if e is None:
                    continue
                er, key = examples.rank(s, e[2], w), (w['id'], field)
                if key not in exs or er < exs[key][0]:
                    exs[key] = (er, n, e[0], e[1])
        db.execute('INSERT INTO sentences VALUES (?,?,?,?,?,?,?,?)', (
            n, s['id'], s['de'], s.get('ru'), s.get('ru_by'), s.get('en'), s.get('en_by'), len(s['tok'])))
        for i, (text, lemma, upos, morph, ref) in enumerate(s['tok']):
            if ref not in (None, '?') and ref not in ids:
                sys.exit(f'{s["id"]}: токен {text} → {ref}, такого слова нет (сначала verify.py)')
            m = morphs.setdefault((upos, morph), len(morphs) + 1)
            db.execute('INSERT INTO tokens VALUES (?,?,?,?,?,?)',
                       (n, i, text, None if lemma == text else lemma, m, ref if ref != '?' else None))
    facts = verb_facts(tatoeba, {i: w for i, (pos, w) in course.items() if pos == 'verb'})
    db.executemany('UPDATE words SET refl = ?, asked = ? WHERE id = ?',
                   [(int(f['refl']), json.dumps(f['asked']) if f['asked'] else None, i) for i, f in facts.items()])
    db.executemany('INSERT INTO morphs VALUES (?,?,?)', [(m, u, x) for (u, x), m in morphs.items()])
    db.executemany('INSERT INTO clozes VALUES (?,?,?,?,?)', [(i, f, n_, g, sec) for (i, f), (_, n_, g, sec) in sorted(gaps.items())])
    db.executemany('INSERT INTO examples VALUES (?,?,?,?,?)', [(i, f, n_, t, a) for (i, f), (_, n_, t, a) in sorted(exs.items())])
    src = letters.sources()
    abc = letters.build()
    for i, (r, total, ok, ws) in enumerate(abc):
        refs = [{'url': src[x['src']]['url'], 'at': x['at']} for x in r.get('sources', [])]
        db.execute('INSERT INTO letters VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', (
            r['id'], i, r.get('glyph'), r.get('name'), r.get('name_ipa'), r.get('sound'), r.get('ipa'), r.get('graph'),
            r.get('when'), json.dumps(r.get('near', []), ensure_ascii=False), json.dumps(r.get('like', []), ensure_ascii=False),
            json.dumps(ws, ensure_ascii=False), total, ok, json.dumps(refs, ensure_ascii=False)))
    n_frames = 0
    for k, (r, fs) in enumerate(cells.build()):
        refs = [{'url': src[x['src']]['url'], 'at': x['at']} for x in r['sources']]
        db.execute('INSERT INTO cells VALUES (?,?,?,?,?,?,?,?,?)', (r['id'], k, r['rule'], r['title'], r['answer'], r['text'],
                   json.dumps(r['pairs'], ensure_ascii=False), json.dumps(r['why'], ensure_ascii=False), json.dumps(refs, ensure_ascii=False)))
        db.executemany('INSERT INTO frames VALUES (?,?,?,?,?,?,?,?,?,?,?)', [
            (r['id'], i, row_of[f['id']], *f['gap'], *f['mark'], json.dumps(f['words']),
             json.dumps(f['buttons'], ensure_ascii=False) if 'buttons' in f else None, f.get('right'), f.get('why', 0)) for i, f in enumerate(fs)])
        n_frames += len(fs)
    num = nums.build()
    for k, (r, ws) in enumerate(num):
        refs = [{'url': src[x['src']]['url'], 'at': x['at']} for x in r['sources']]
        db.execute('INSERT INTO numbers VALUES (?,?,?,?,?,?,?)', (r['id'], k, r['title'], r['text'], json.dumps(r['shown']),
                   json.dumps(ws, ensure_ascii=False), json.dumps(refs, ensure_ascii=False)))
    abc_ids = [r['id'] for r, *_ in abc]
    said = [p for _, _, m in load_course() for p in m['phrases']]
    for k, p in enumerate(said):
        db.execute('INSERT INTO phrases VALUES (?,?,?,?,?)', (p['id'], k, p['de'], p['ru'], letters.spoken(p['de'], ts)))
    for k, (_, name, m) in enumerate(load_course()):
        items = module_items(m, abc_ids)
        miss = [i for i in items if i not in ids and i not in abc_ids and i not in {p['id'] for p in said}]
        if miss:
            sys.exit(f'{name}: {", ".join(miss)}, таких записей нет (сначала verify.py)')
        dialog = [{**{x: v for x, v in sc.items() if x != 'sources'}, 'refs': module_refs(src, sc.get('sources', []))} for sc in m['dialog']]
        sections = [{**{x: v for x, v in sc.items() if x != 'sources'}, 'refs': module_refs(src, sc['sources'])} for sc in m['sections']]
        db.execute('INSERT INTO modules VALUES (?,?,?,?,?,?,?,?,?,?)', (m['id'], k, m['title'], m['goal'], json.dumps(items, ensure_ascii=False),
                   json.dumps(m['opens']), json.dumps(dialog, ensure_ascii=False), json.dumps(sections, ensure_ascii=False),
                   json.dumps(m['steps']), json.dumps(m['read'])))
    db.commit()
    db.execute('VACUUM')
    db.close()
    os.replace(tmp, OUT)
    # приложение качает сжатую копию и распаковывает её DecompressionStream
    with open(OUT, 'rb') as f, open(OUT + '.gz', 'wb') as raw, \
            gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as g:
        shutil.copyfileobj(f, g)
    print(f'{os.path.relpath(OUT, ROOT)}: слов {len(ids)}, подсказок {n_hints}, фраз {n}, для пропуска {", ".join(f"{f} {sum(k[1] == f for k in gaps)}" for f in clozes.GAPS)}, примеров {len(exs)}, букв и сочетаний {len(abc)}, фраз клеток правила {n_frames}, чисел {sum(len(ws) for _, ws in num)}, возвратных {sum(f['refl'] for f in facts.values())}, безличных {sum(bool(f['asked']) for f in facts.values())}, '
          f'{os.path.getsize(OUT) / 1e6:.1f} МБ, сжатая {os.path.getsize(OUT + ".gz") / 1e6:.1f} МБ')
    # пакеты записей: буквы — в сборке приложения, слова — по кнопке (vite.config.ts)
    for name in media.PACKS:
        b = media.pack(name)
        open(os.path.join(os.path.dirname(OUT), f'media-{name}.bin'), 'wb').write(b)
        print(f'пакет записей {name}: {len(b) / 1e6:.1f} МБ')
    # перевод — ответ «Слов»: сколько из LLM и с общим первым переводом (списком — tools/ru_report.py -v)
    translations.report(False)


if __name__ == '__main__':
    main()
