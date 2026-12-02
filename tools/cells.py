"""Клетки правила (docs/ex-neg.md): записи cells/*.yaml и рамки — фразы курса, где клетка стоит на месте пропуска.

Рамка — фраза с одним nicht или kein, где правило решает ответ по тому, что справа (разметка spaCy в sentences/):
  kein + существительное без артикля (с прилагательными)  — клетка neg-kein
  nicht + der, mein, dieser                              — neg-art
  nicht + глагол, прилагательное, наречие, предлог       — neg-verb
Не рамка: пропуск в конце фразы (kein там не бывает — ответ виден по месту); nicht + существительное без артикля или
ein (исключения: «nicht Ski fahren», «nicht ein Wort»); kein-местоимение; существительное, перед которым в корпусе бывает
голое nicht (верны оба); «sondern», «nur» (противопоставление); два отрицания; длиннее MAX слов; нет перевода; слово вне
курса или существительное и глагол без привязки к слову курса. Работает без data/raw: в CI и в сборке.
"""
import collections, glob, json, os, re

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# доля правила на фразах курса там, где выбор есть (за отрицанием существительное): слабее — не правило (verify.py)
MIN_SHARE = 0.75
# фраз клетки на знакомстве; рамок у клетки — не меньше
SHOWN = 3
MAX = 10
SKIP = {'ADJ', 'ADV', 'NUM'}
# у токенов этих видов слова — слова курса (words/): фраза годится, только если все они привязаны
LINKED = {'NOUN', 'VERB', 'AUX'}
KEIN = {'kein', 'keine', 'keinen', 'keinem', 'keiner', 'keines', 'keins'}


def records():
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'cells', '*.yaml'))):
        rule = os.path.splitext(os.path.basename(p))[0]
        out += [{**r, 'rule': rule} for r in yaml.safe_load(open(p, encoding='utf-8'))]
    return out


def sentences():
    for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', '*', '*.jsonl'))):
        if os.path.basename(os.path.dirname(p)) in ('tatoeba', 'wikt', 'gen'):
            for line in open(p, encoding='utf-8'):
                yield json.loads(line)


def target(tok, i):
    """Что за отрицанием: (вид, номер токена). Прилагательные, наречия и числа пропускает: kein großes Problem."""
    j = i + 1
    while j < len(tok) and tok[j][2] in SKIP:
        j += 1
    if j >= len(tok):
        return 'end', j
    t = tok[j]
    if t[2] == 'DET':
        f = dict(x.split('=') for x in t[3].split('|') if '=' in x)
        return ('ein' if t[1] == 'ein' or f.get('Definite') == 'Ind' and f.get('PronType') == 'Art' else 'def'), j
    if t[2] == 'NOUN':
        return 'bare', j
    if t[2] == 'PROPN':
        return 'name', j
    return 'other', j


def case(tok, i):
    """Вид отрицания на токене i (None — не отрицание): kein-bare, kein-pron, nicht-def, nicht-name, nicht-ein,
    nicht-bare, nicht-other."""
    low = tok[i][0].lower()
    if low in KEIN:
        return 'kein-bare' if tok[i][2] == 'DET' and target(tok, i)[0] == 'bare' else 'kein-pron'
    if low == 'nicht':
        return {'def': 'nicht-def', 'name': 'nicht-name', 'ein': 'nicht-ein', 'bare': 'nicht-bare'}.get(target(tok, i)[0], 'nicht-other')
    return None


def share(ss):
    """Доля правила там, где выбор есть (за отрицанием существительное): (верно, всего)."""
    by = collections.Counter(c for s in ss for i in range(len(s['tok'])) if (c := case(s['tok'], i)))
    n = sum(by[k] for k in ('kein-bare', 'nicht-def', 'nicht-name', 'nicht-ein', 'nicht-bare'))
    return n - by['nicht-ein'] - by['nicht-bare'], n


def spans(de, tok):
    """Место каждого токена в тексте фразы: [(начало, длина)] или None, если токен не нашёлся."""
    out, at = [], 0
    for t in tok:
        k = de.find(t[0], at)
        if k < 0:
            return None
        out.append((k, len(t[0])))
        at = k + len(t[0])
    return out


def end(tok, j):
    """Пропуск перед концом фразы: за ним знак, ничего или только отделяемая приставка («Rühr mich nicht an!»)."""
    rest = [t for t in tok[j:] if t[2] != 'PUNCT']
    return j >= len(tok) or tok[j][2] == 'PUNCT' or not rest or len(rest) == 1 and rest[0][2] == 'ADP'


def mark(tok, i, cell):
    """Решающее во фразе — токены [от, до]: существительное с артиклем, у клетки глагола — слова до него."""
    _, j = target(tok, i)
    if cell != 'neg-verb':
        k = next((k for k in range(j, len(tok)) if tok[k][2] in ('NOUN', 'PROPN')), j)
        return (i + 1 if cell == 'neg-kein' else j), k
    if j > i + 1:
        return i + 1, j - 1
    if tok[j][2] == 'ADP':
        return j, next((k for k in range(j + 1, min(j + 4, len(tok))) if tok[k][2] in ('NOUN', 'PROPN')), j)
    return j, j


def frames(ss, course, freq):
    """Рамки по клеткам: {клетка: [рамка]}, рамка — {id, gap, mark, text, words}; gap и mark — [начало, длина]
    в тексте фразы. Порядок — простые раньше (перевод людей, короче, частые слова): первые SHOWN — на знакомстве."""
    ss = list(ss)
    both = set()
    for s in ss:
        tok = s['tok']
        for i in range(len(tok)):
            if case(tok, i) == 'nicht-bare':
                both.add(tok[target(tok, i)[1]][1])
    out = collections.defaultdict(list)
    for s in ss:
        tok = s['tok']
        negs = [(i, c) for i in range(len(tok)) if (c := case(tok, i))]
        if len(negs) != 1 or not s.get('ru') or re.search(r'\b(sondern|nur)\b', s['de']):
            continue
        i, c = negs[0]
        cell = {'kein-bare': 'neg-kein', 'nicht-def': 'neg-art', 'nicht-other': 'neg-verb'}.get(c)
        j = target(tok, i)[1]
        if not cell or sum(t[2] != 'PUNCT' for t in tok) > MAX or end(tok, i + 1):
            continue
        if cell == 'neg-kein' and tok[j][1] in both:
            continue
        ids = [t[4] for t in tok if t[4]]
        # каждое существительное и глагол фразы — слово курса: непривязанный глагол («Haltet», «bin») ученик не проходил
        if any(x not in course for x in ids) or any(t[2] in LINKED and not t[4] for t in tok):
            continue
        at = spans(s['de'], tok)
        if at is None:
            continue
        a, b = mark(tok, i, cell)
        rank = (not str(s.get('ru_by', '')).startswith('tatoeba'), len(tok), max((freq.get(x) or 10 ** 9 for x in ids), default=0))
        out[cell].append((rank, {'id': s['id'], 'gap': list(at[i]), 'mark': [at[a][0], at[b][0] + at[b][1] - at[a][0]],
                                 'words': sorted(set(ids)), 'text': s['de'][at[a][0]:at[b][0] + at[b][1]]}))
    return {k: shown([f for _, f in sorted(v, key=lambda x: x[0])]) for k, v in out.items()}


def shown(fs):
    """Первыми — SHOWN рамок для знакомства, с разными решающими словами."""
    head, seen = [], set()
    for f in fs:
        k = f['text'].lower()
        if k not in seen:
            seen.add(k)
            head.append(f)
        if len(head) == SHOWN:
            break
    return head + [f for f in fs if f not in head]


def course():
    """Слова курса: {id: частотность}."""
    out = {}
    for p in glob.glob(os.path.join(ROOT, 'words', '*', '*.yaml')):
        for w in yaml.safe_load(open(p, encoding='utf-8')) or []:
            if w.get('level'):
                out[w['id']] = w.get('freq')
    return out


def build():
    """Клетки с рамками: [(запись, рамки)] в порядке записей."""
    words = course()
    fs = frames(sentences(), set(words), words)
    return [(r, fs.get(r['id'], [])) for r in records()]


def check(errors):
    """Клетки: источники есть в rules/sources.yaml, у каждой два источника, доля правила не меньше MIN_SHARE, рамок не
    меньше SHOWN, ответ — nicht или kein. Возвращает число клеток."""
    src = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    rows = build()
    ok, n = share(sentences())
    if n == 0 or ok / n < MIN_SHARE:
        errors['cells'].append(f'neg: правило верно в {ok} из {n} фраз — меньше {MIN_SHARE:.0%}')
    for r, fs in rows:
        refs = r.get('sources', [])
        if any(x['src'] not in src for x in refs):
            errors['cells'].append(f'{r["id"]}: источника нет в rules/sources.yaml')
        if len({x['src'] for x in refs}) < 2:
            errors['cells'].append(f'{r["id"]}: источников {len({x["src"] for x in refs})}, нужно два')
        if r['answer'] not in ('nicht', 'kein'):
            errors['cells'].append(f'{r["id"]}: ответ {r["answer"]} — не nicht и не kein')
        if len(fs) < SHOWN:
            errors['cells'].append(f'{r["id"]}: фраз {len(fs)}, нужно {SHOWN}')
    return len(rows)
