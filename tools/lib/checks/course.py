"""Курс: модули — решения, проверяются ссылки, источники и что раздел у правила один (docs/course.md, «Проверки»)."""
import collections, os

import course
from letters import spoken, transcriptions
from srcs import ROOT

SCENE = {'title', 'lead', 'audio', 'sources', 'lines'}
SECTION = {'id', 'title', 'text', 'table', 'note', 'explains', 'sources'}


def check(words, letters, sources, errors):
    """words — записи курса {id: запись}, letters — id букв по порядку, sources — rules/sources.yaml. Число модулей."""
    lemmas = {w['lemma'] for w in words.values()}
    mods = course.load()
    said = {p.get('id') for _, _, m in mods if isinstance(m.get('phrases'), list) for p in m['phrases']}
    known = set(words) | set(letters) | said
    placed, sections, explained = {}, set(), {}
    ts = transcriptions()
    for k, (n, name, m) in enumerate(mods, 1):
        err = lambda kind, msg, name=name: errors[f'course-{kind}'].append(f'{name}: {msg}')  # noqa: E731
        if list(m) != course.KEYS:
            err('schema', f'поля {list(m)}, нужно {course.KEYS}')
            continue
        if n != k or name != f'{k:02d}-{m["id"]}.yaml':
            err('name', f'файл должен называться {k:02d}-{m["id"]}.yaml: модули по порядку с 1')
        for i, c in collections.Counter(m['items']).items():
            if c > 1:
                err('dup', f'{i} дважды')
        for i in course.items(m, letters):
            if i not in known:
                err('ref', f'{i} — не запись курса и не буква')
            elif i in placed:
                err('dup', f'{i} уже в модуле {placed[i]}')
            else:
                placed[i] = m['id']
        if not m['opens'] or not all(isinstance(x, str) for x in m['opens']):
            err('opens', 'opens — список id упражнений')
        phrases(m, ts, err)
        for s in m['dialog']:
            scene(s, sources, err)
        for s in m['sections']:
            section(s, known, lemmas, sources, sections, explained, m['id'], err)
        steps(m, course.items(m, letters), err)
    return len(mods)


def steps(m, items, err):
    """Части и «Почитать»: вместе все разделы по порядку, каждый один раз; раздел «Почитать» ничего не объясняет;
    каждый элемент модуля объясняет раздел модуля — иначе он не попадёт ни в одно занятие части (docs/course.md, «Части»)."""
    ids = [s.get('id') for s in m['sections']]
    flat = [x for st in m['steps'] for x in (st if isinstance(st, list) else [st])]
    read = m['read'] if isinstance(m['read'], list) else [m['read']]
    if not all(isinstance(st, list) and st for st in m['steps']) or flat + read != ids:
        err('steps', f'steps {m["steps"]} и read {m["read"]}: части — непустые списки id разделов, потом «Почитать»; '
                     f'вместе все разделы по порядку {ids}')
    if busy := [s['id'] for s in m['sections'] if s.get('id') in read and s.get('explains')]:
        err('steps', f'{", ".join(busy)}: раздел «Почитать» без занятия — explains пустой')
    told = {x for s in m['sections'] for x in s.get('explains', [])}
    alone = [i for i in items if i not in told]
    if alone:
        err('steps', f'{", ".join(alone)}: не объясняет ни один раздел модуля — в занятие части не попадёт')


def phrases(m, ts, err):
    """Готовая фраза: id Tatoeba, текст и перевод; IPA у каждого её слова (ts — evidence/ipa.jsonl); она элемент своего
    модуля, а t:<id> в items — фраза этого модуля."""
    ids = []
    for p in m['phrases']:
        if set(p) != course.PHRASE or not str(p['id']).startswith('t:') or not p['de'] or not p['ru']:
            err('phrase', f'фраза {p}: нужны id t:<число>, de, ru')
            continue
        if not spoken(p['de'], ts):
            err('phrase', f'{p["id"]} {p["de"]}: не у всех слов есть IPA в evidence/ipa.jsonl (tools/import_ipa.py)')
        ids.append(p['id'])
    for i, c in collections.Counter(ids).items():
        if c > 1:
            err('phrase', f'{i}: фраза дважды')
    said = [i for i in m['items'] if str(i).startswith('t:')]
    if missing := [i for i in ids if i not in said]:
        err('phrase', f'{", ".join(missing)}: фраза не в items модуля')
    if other := [i for i in said if i not in ids]:
        err('phrase', f'{", ".join(other)}: в items, но не фраза этого модуля')


def scene(s, sources, err):
    t = s.get('title')
    if not set(s) <= SCENE or not t or not s.get('lines'):
        err('dialog', f'сцена {t}: поля {sorted(s)}, нужны title, lines (и lead, audio, sources)')
        return
    if 'audio' in s and not os.path.exists(os.path.join(ROOT, 'public', 'audio', s['audio'])):
        err('audio', f'сцена {t}: нет public/audio/{s["audio"]}')
    srcs(s.get('sources', []), sources, f'сцена {t}', err)
    for x in s['lines']:
        if not x.get('who') or not x.get('de') or not x.get('ru'):
            err('line', f'сцена {t}: реплика {x} — нужны who, de, ru')
        # реплика без id Tatoeba — из текста источника сцены (check_sources находит её дословно)
        if 'id' not in x and not s.get('sources'):
            err('line', f'сцена {t}: «{x.get("de")}» — нет ни id Tatoeba, ни источника сцены')
        if 'id' in x and not str(x['id']).startswith('t:'):
            err('line', f'сцена {t}: id {x["id"]} — только Tatoeba, t:<число>')


def section(s, known, lemmas, sources, sections, explained, mod, err):
    i = s.get('id')
    if not set(s) <= SECTION or not all(s.get(k) for k in ('id', 'title', 'text', 'sources')) or 'explains' not in s:
        err('section', f'раздел {i}: поля {sorted(s)}, нужны id, title, text, explains, sources')
        return
    if i in sections:
        err('section', f'раздел {i}: id уже есть')
    sections.add(i)
    srcs(s['sources'], sources, f'раздел {i}', err)
    for x in s['explains']:
        if x not in known:
            err('explains', f'раздел {i}: {x} — не запись курса и не буква')
        elif x in explained:
            err('explains', f'раздел {i}: {x} уже объясняет раздел {explained[x]}')
        else:
            explained[x] = f'{mod}/{i}'
    t = s.get('table')
    if t is None:
        return
    kind = t.get('kind')
    if kind not in course.TABLES:
        err('table', f'раздел {i}: вид таблицы {kind}, есть {", ".join(course.TABLES)}')
    elif kind == 'letters':
        bad = [x for x in t.get('ids', []) if x not in known or not x.startswith('l:')]
        if bad or not t.get('ids'):
            err('table', f'раздел {i}: буквы {bad or "—"}')
    elif kind == 'gloss':
        bad = [r for r in t.get('rows', []) if r[0] not in known or len(r) > 2]
        if bad or not t.get('rows'):
            err('table', f'раздел {i}: строки {bad or "—"} — [id слова, пометка?]')
    elif kind == 'rules':
        # примеры правила — слова курса: их произношение есть в выписках
        bad = [x for r in t.get('rows', []) for x in r[1:] if x not in lemmas]
        if bad or not t.get('rows') or any(len(r) < 2 for r in t['rows']):
            err('table', f'раздел {i}: примеры {bad or "—"} — слова курса, строка [правило, пример, …]')
    elif not t.get('rows') or any(not 2 <= len(r) <= 3 for r in t['rows']):
        err('table', f'раздел {i}: строки — [по-немецки, перевод, пометка?]')


def srcs(xs, sources, where, err):
    for x in xs:
        if set(x) != {'src', 'at', 'find'} or x['src'] not in sources:
            err('source', f'{where}: {x} — нужны src из rules/sources.yaml, at, find')
