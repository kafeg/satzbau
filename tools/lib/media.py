"""Пакеты записей (docs/app.md, «Озвучка»): evidence/audio.jsonl (отбор tools/import_audio.py) и media/<пакет>/*.m4a.

Пакет — один файл: 4 байта длины заголовка (little-endian), заголовок JSON `{"keys": {текст: [смещение, длина]}}`,
потом записи m4a подряд; смещение — от конца заголовка. Ключ — текст, который озвучивает приложение: слово как
лемма, у буквы — строчная буква (её название). Работает без сети и data/raw: в CI и в сборке.
"""
import collections, json, os, re, struct

from srcs import ROOT

EVIDENCE = os.path.join(ROOT, 'evidence', 'audio.jsonl')
MEDIA = os.path.join(ROOT, 'media')
PACKS = ['letters', 'words']
OK = re.compile(r'^(CC0|Public domain|PD|CC BY(-SA)? [0-9.]+)', re.I)


def rows():
    return [json.loads(x) for x in open(EVIDENCE, encoding='utf-8')]


def path(row):
    name = re.sub(r'\.(ogg|oga|wav|flac|mp3)$', '', row['file'], flags=re.I).replace('_', ' ')
    return os.path.join(MEDIA, row['pack'], name + '.m4a')


def key(row):
    return row['key'].removeprefix('l:') if row['pack'] == 'letters' else row['key']


def pack(name):
    """Байты пакета."""
    keys, parts, at, put = {}, [], 0, {}
    for r in rows():
        if r['pack'] != name:
            continue
        if not os.path.exists(path(r)):
            continue  # нет файла — ошибка verify (check); сборка без него, голос устройства
        if path(r) not in put:  # одна запись на несколько ключей (Wagen, wagen) — в пакете один раз
            b = open(path(r), 'rb').read()
            put[path(r)] = [at, len(b)]
            parts.append(b)
            at += len(b)
        keys[key(r)] = put[path(r)]
    head = json.dumps({'keys': keys}, ensure_ascii=False, separators=(',', ':')).encode()
    return struct.pack('<I', len(head)) + head + b''.join(parts)


def credits():
    """«Jeuwre (4211), T.Voekler (3), …; CC BY-SA 4.0, CC BY-SA 3.0, …» — авторы по числу записей и лицензии."""
    rs = rows()
    # одно имя по-разному: «User:Tosca», «jeuwre»
    name = {}
    for r in rs:
        a = r['author'].removeprefix('User:') or 'автор не указан'
        name.setdefault(a.casefold(), a)
    by = collections.Counter(name[(r['author'].removeprefix('User:') or 'автор не указан').casefold()] for r in rs)
    lic = collections.Counter(r['license'] for r in rs)
    return f'{", ".join(f"{a} ({n})" for a, n in by.most_common())}; {", ".join(x for x, _ in lic.most_common())}'


def check(errors):
    """Записи: пакет известен, лицензия свободная, ключ один раз в пакете, файл в media/ есть, лишних файлов нет."""
    rs = rows()
    seen = collections.Counter((r['pack'], key(r)) for r in rs)
    for r in rs:
        k = f'{r["pack"]} {r["key"]}'
        if r['pack'] not in PACKS:
            errors['media'].append(f'{k}: пакета нет')
        if not OK.match(r['license']):
            errors['media'].append(f'{k}: лицензия {r["license"]}')
        if seen[(r['pack'], key(r))] > 1:
            errors['media'].append(f'{k}: ключ повторяется')
        if not os.path.exists(path(r)):
            errors['media'].append(f'{k}: нет {os.path.relpath(path(r), ROOT)}')
    # De-Wagen и De-wagen — разные файлы Commons, но один путь на macOS: запись одного слова затрёт другую
    by = collections.defaultdict(set)
    for r in rs:
        by[path(r).casefold()].add(r['file'])
    for fs in by.values():
        if len(fs) > 1:
            errors['media'].append(f'{", ".join(sorted(fs))}: имена отличаются только регистром')
    want = {os.path.abspath(path(r)) for r in rs}
    for d, _, fs in os.walk(MEDIA):
        for f in fs:
            if os.path.abspath(os.path.join(d, f)) not in want:
                errors['media'].append(f'{os.path.relpath(os.path.join(d, f), ROOT)}: файл не из evidence/audio.jsonl')
    return len(rs)
