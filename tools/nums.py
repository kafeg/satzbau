"""Числа 0–1000 (docs/ex-num.md): ступени numbers/numbers.yaml и слово каждого числа по правилу сборки.

Правило: слова наизусть — у ступеней (words: 0–12, особые 16, 17, 20, 30, 60, 70, 100, 1000), остальное собирается:
13–19 — единицы + zehn, десятки — единицы + zig, 21–99 — единицы (eins → ein) + und + десятки, 100–999 — сотни
(hundert, zweihundert…) + остальное слитно; верно и einhundert, eintausend, hundertundeins. Проверка на словаре — по выписке dewikt (evidence/numbers.jsonl): у каждого
собранного слова, что есть в словаре, значение из глоссы («zwischen sechsundvierzig und achtundvierzig») совпадает.
Работает без data/raw: в CI и в сборке.
"""
import json, os, re

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOP = 1000


def records():
    return yaml.safe_load(open(os.path.join(ROOT, 'numbers', 'numbers.yaml'), encoding='utf-8'))


def values(rec):
    """Числа ступени."""
    lo, hi = (int(x) for x in rec['id'][2:].split('-'))
    if rec['rule'] == 'tens':
        return list(range(lo, hi + 1, 10))
    if rec['rule'] == 'units-tens':
        return [n for n in range(lo, hi + 1) if n % 10]
    return list(range(lo, hi + 1))


def table(recs):
    """Число → его написания, первое — основное (hundert; einhundert тоже верно)."""
    fixed = {int(k): v for r in recs for k, v in (r.get('words') or {}).items()}
    unit = {u: fixed[u] for u in range(1, 10)}
    pre = {**unit, 1: unit[1].removesuffix('s')}   # в сложном слове eins → ein: einundzwanzig, einhundert
    out = {}
    for n in range(TOP + 1):
        if n in fixed:
            w = fixed[n]
        elif n < 20:
            w = unit[n - 10] + 'zehn'
        elif n < 100 and n % 10 == 0:
            w = unit[n // 10] + 'zig'
        elif n < 100:
            w = pre[n % 10] + 'und' + out[n - n % 10][0]
        else:
            h, r = divmod(n, 100)
            w = ('' if h == 1 else pre[h]) + fixed[100] + (out[r][0] if r else '')
        out[n] = [w]
    # тоже верно: einhundert, eintausend; dreihundert(und)einundzwanzig — und после сотен
    for n in range(100, 200):
        out[n].append(pre[1] + out[n][0])
    out[TOP].append(pre[1] + out[TOP][0])
    for n in range(101, TOP):
        h = fixed[100]
        out[n] += [w.replace(h, h + 'und', 1) for w in out[n] if n % 100]
    return out


def evidence():
    path = os.path.join(ROOT, 'evidence', 'numbers.jsonl')
    return [json.loads(x) for x in open(path, encoding='utf-8')]


# глосса → значение: соседи (zwischen 46 und 48; folgt … vorangeht), цифры, «nach», «vor», «plus», «Multiplikation», «Addition»
GLOSS = [
    (re.compile(r'zwischen (\S+) und (\S+?)[;,]?(?:\s|$)'), lambda a, b: (a + b) / 2 if b - a == 2 else None),
    (re.compile(r'Zahl (\S+) folgt und der Zahl (\S+) vorangeht'), lambda a, b: (a + b) / 2 if b - a == 2 else None),
    (re.compile(r'Zahlzeichen „?(\d+)“?'), lambda a: a),
    (re.compile(r'Ziffer „(\d+)“'), lambda a: a),
    (re.compile(r'Kardinalzahl nach (\S+)$'), lambda a: a + 1),
    (re.compile(r'Kardinalzahl vor (\S+?);'), lambda a: a - 1),
    (re.compile(r'(\S+) plus (\S+)$'), lambda a, b: a + b),
    (re.compile(r'Multiplikation (?:der Zahl |von )?(\S+) mit (?:der Zahl )?(\S+) ergibt'), lambda a, b: a * b),
    (re.compile(r'Addition von (\S+) und (\S+) ergibt'), lambda a, b: a + b),
]


def gloss_value(gloss, word_of):
    """Значение из глоссы dewikt: соседи, цифры, «плюс», «умножить»; слова — по таблице правила (word_of), цифры — как есть."""
    def num(x):
        x = x.strip('„“.,;')
        return int(x.replace('.', '')) if re.fullmatch(r'[\d.]+', x) else word_of.get(x)
    for rx, f in GLOSS:
        m = rx.search(gloss)
        if m:
            xs = [num(g) for g in m.groups()]
            return f(*xs) if None not in xs else None
    return None


def build():
    """[(запись, [(число, написания)])] по порядку новых."""
    recs = records()
    t = table(recs)
    return [(r, [(n, t[n]) for n in values(r)]) for r in recs]


def check(errors):
    """Ступени: два источника, числа ступеней — ровно 0–1000; слова наизусть есть в словаре; у собранных слов, что есть в
    словаре, значение из глоссы совпадает. Возвращает (ступеней, слов в словаре, проверено значением)."""
    src = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    recs = records()
    covered = sorted(n for r in recs for n in values(r))
    if covered != list(range(TOP + 1)):
        errors['numbers'].append('ступени не покрывают 0–1000 ровно по одному разу')
    for r in recs:
        refs = r.get('sources', [])
        if any(x['src'] not in src for x in refs):
            errors['numbers'].append(f'{r["id"]}: источника нет в rules/sources.yaml')
        if len({x['src'] for x in refs}) < 2:
            errors['numbers'].append(f'{r["id"]}: меньше двух разных источников')
        if not set(r['shown']) <= set(values(r)):
            errors['numbers'].append(f'{r["id"]}: shown — не числа ступени')
    t = table(recs)
    word_of = {w: n for n, ws in t.items() for w in ws}
    ev = {x['word']: x['gloss'] for x in evidence()}
    for r in recs:
        for k, w in (r.get('words') or {}).items():
            if w not in ev:
                errors['numbers'].append(f'{r["id"]}: {k} — {w}: нет в выписке dewikt')
    seen = checked = 0
    for n, ws in t.items():
        for w in ws:
            if w not in ev:
                continue
            seen += 1
            v = gloss_value(ev[w], word_of)
            if v is None:
                continue
            checked += 1
            if v != n:
                errors['numbers'].append(f'{w}: по правилу {n}, по глоссе dewikt {v:g} («{ev[w]}»)')
    return len(recs), seen, checked
