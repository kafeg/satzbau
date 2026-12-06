"""Рамки «aber или sondern» (docs/ex-sondern.md, cells/sondern.yaml): пропуск — союз aber или sondern после запятой,
кнопки — оба (buttons), ответ — союз из фразы (right). Клетка — по тому, что перед пропуском:
  sondern-neg  — отрицание (nicht, kein, nie, nichts, niemand): второе — вместо отрицаемого (nicht A, sondern B;
                 nicht nur …, sondern auch)
  sondern-aber — отрицания нет: sondern без него не бывает, только aber
aber после отрицания (nicht groß, aber gemütlich) — по смыслу, не по форме: такие фразы не берём. Решающее — отрицание
с тем, что оно отрицает, до запятой; у aber — часть фразы до запятой. Союз — токен CCONJ (aber частицей — ADV, не он).
Общий отбор — tools/lib/cells.py.
"""
ANSWERS = {'aber', 'sondern'}
BUTTONS = ['aber', 'sondern']
NEG = {'nicht', 'kein', 'nie', 'niemals', 'nichts', 'niemand'}


def conj(t):
    return t[2] == 'CCONJ' and t[0].lower() in ANSWERS


def negation(tok, i):
    """Последнее отрицание перед токеном i: номер токена или None."""
    return next((j for j in range(i - 1, -1, -1) if tok[j][1].lower() in NEG), None)


def gaps(ss, words):
    """Пропуски: (фраза, клетка, номер токена, решающее [от, до], поля рамки: buttons, right, why)."""
    for s in ss:
        tok = s['tok']
        for i, t in enumerate(tok):
            if not conj(t) or i < 2 or tok[i - 1][0] != ',':
                continue
            p, n = t[0].lower(), negation(tok, i)
            # начало части фразы до запятой
            a = max((j + 1 for j in range(i - 1) if tok[j][2] == 'PUNCT'), default=0)
            if p == 'sondern' and n is not None:
                nur = n + 1 < i and tok[n][0].lower() == 'nicht' and tok[n + 1][0].lower() == 'nur'
                # отрицание последним (Existiere nicht) — решающее с тем, что перед ним
                yield s, 'sondern-neg', i, (a if n == i - 2 else n, i - 2), {'buttons': BUTTONS, 'right': p, 'why': int(nur)}
            elif p == 'aber' and n is None and a < i - 1:
                yield s, 'sondern-aber', i, (a, i - 2), {'buttons': BUTTONS, 'right': p, 'why': 0}


def intro(f):
    """На знакомстве сначала главное у клетки: nicht A, sondern B — раньше nicht nur …, sondern auch."""
    return f['why']


def distinct(f):
    """На знакомстве — разные отрицания (nicht, kein, nicht nur) и разное начало."""
    return f['why'], f['text'].split()[0].lower()


def share(ss, words):
    """Доля правила на разметке фраз: sondern — после отрицания, без отрицания — aber (верно, всего). aber после
    отрицания правило не решает: по смыслу, не считаем."""
    ok = n = 0
    for s in ss:
        tok = s['tok']
        for i, t in enumerate(tok):
            if not conj(t):
                continue
            neg = negation(tok, i) is not None
            if t[0].lower() == 'aber' and neg:
                continue
            n += 1
            ok += (t[0].lower() == 'sondern') == neg
    return ok, n
