"""Рамки «nicht или kein» (docs/ex-neg.md, cells/neg.yaml): фраза с одним nicht или kein, где правило решает ответ по
тому, что справа (разметка spaCy в sentences/):
  kein + существительное без артикля (с прилагательными)  — клетка neg-kein
  nicht + der, mein, dieser                              — neg-art
  nicht + глагол, прилагательное, наречие, предлог       — neg-verb
Не рамка: пропуск в конце фразы (kein там не бывает — ответ виден по месту); nicht + существительное без артикля или
ein (исключения: «nicht Ski fahren», «nicht ein Wort»); kein-местоимение; существительное, перед которым в корпусе бывает
голое nicht (верны оба); «sondern», «nur» (противопоставление); два отрицания. Общий отбор — tools/lib/cells.py.
"""
import collections, re

SKIP = {'ADJ', 'ADV', 'NUM'}
KEIN = {'kein', 'keine', 'keinen', 'keinem', 'keiner', 'keines', 'keins'}
ANSWERS = {'nicht', 'kein'}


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


def share(ss, words):
    """Доля правила там, где выбор есть (за отрицанием существительное): (верно, всего)."""
    by = collections.Counter(c for s in ss for i in range(len(s['tok'])) if (c := case(s['tok'], i)))
    n = sum(by[k] for k in ('kein-bare', 'nicht-def', 'nicht-name', 'nicht-ein', 'nicht-bare'))
    return n - by['nicht-ein'] - by['nicht-bare'], n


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


def gaps(ss, words):
    """Пропуски: (фраза, клетка, номер токена-пропуска, решающее [от, до], доп. поля рамки)."""
    ss = list(ss)
    both = set()
    for s in ss:
        tok = s['tok']
        for i in range(len(tok)):
            if case(tok, i) == 'nicht-bare':
                both.add(tok[target(tok, i)[1]][1])
    for s in ss:
        tok = s['tok']
        negs = [(i, c) for i in range(len(tok)) if (c := case(tok, i))]
        if len(negs) != 1 or re.search(r'\b(sondern|nur)\b', s['de']):
            continue
        i, c = negs[0]
        cell = {'kein-bare': 'neg-kein', 'nicht-def': 'neg-art', 'nicht-other': 'neg-verb'}.get(c)
        if not cell or end(tok, i + 1) or cell == 'neg-kein' and tok[target(tok, i)[1]][1] in both:
            continue
        yield s, cell, i, mark(tok, i, cell), {}
