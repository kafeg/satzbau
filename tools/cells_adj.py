"""Рамки «Окончания прилагательных» (docs/ex-adj.md, cells/adj.yaml): пропуск — окончание прилагательного перед
существительным в Nominativ и Akkusativ (ein tief___ See), кнопки — -e, -en, -er, -es, ответ — окончание из фразы
(right). Клетки — склонение: adj-weak (после der-слова), adj-mixed (после ein-слова), adj-strong (без артикля).
Рамка годится, если окончание по таблице (склонение — по слову перед прилагательным, род — по words/, число и падеж —
по разметке) равно окончанию во фразе: так отсекаются и ошибки разметки, и неграмматичные фразы. Ещё: положительная
степень, прямо перед существительным курса с одним родом, основа — лемма (или лемма без -er: nächster); перед ним нет
другого прилагательного (окончание соседа подсказало бы); у мужского рода без артикля падеж решён. Общий отбор —
tools/cells.py.
"""
ANSWERS = {'ending'}
ENDINGS = ['e', 'en', 'er', 'es']
# окончание: склонение → падеж → род (pl — мн. ч.); en.wikipedia «German declension», de.wikipedia «Deutsche Deklination»
TABLE = {
    'weak': {'Nom': dict(m='e', f='e', n='e', pl='en'), 'Acc': dict(m='en', f='e', n='e', pl='en')},
    'mixed': {'Nom': dict(m='er', f='e', n='es', pl='en'), 'Acc': dict(m='en', f='e', n='es', pl='en')},
    'strong': {'Nom': dict(m='er', f='e', n='es', pl='e'), 'Acc': dict(m='en', f='e', n='es', pl='e')},
}
DER = ('der', 'die', 'das', 'den', 'dies', 'jed', 'welch', 'all', 'jen', 'solch', 'manch')
EIN = ('ein', 'kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'euer', 'eur')
# вариант правила строкой (cells/adj.yaml, why): м. р. Nom, м. р. Acc, ж. р., ср. р., мн. ч.
WHY = {('m', 'Nom'): 0, ('m', 'Acc'): 1, 'f': 2, 'n': 3, 'pl': 4}
SHOWING = {'der', 'den', 'ein', 'einen', 'er', 'ihn', 'ich', 'mich', 'du', 'dich', 'wir', 'wer', 'wen', 'man'}


def feats(s):
    return dict(x.split('=', 1) for x in s.split('|') if '=' in x)


def ending(form, lemma):
    """(основа, окончание) по лемме или None: nächsten → (nächst, en) у леммы nächster; dunkle, größere — None."""
    f, l = form.lower(), lemma.lower()
    for stem in (l, l[:-2] if l.endswith('er') else None):
        if stem and f.startswith(stem) and f[len(stem):] in ENDINGS:
            return form[:len(stem)], f[len(stem):]
    return None


def decl(t):
    """Склонение по слову перед прилагательным: ein-слово — mixed, der-слово — weak; не артикль — None."""
    w = t[0].lower()
    if t[2] != 'DET':
        return None
    if w.startswith(EIN):
        return 'mixed'
    return 'weak' if w.startswith(DER) else None


def muted(tok, k):
    t = tok[k]
    if feats(t[3]).get('Case') not in ('Nom', 'Acc') or k > 0 and tok[k - 1][2] == 'ADP':
        return False
    return t[0].lower() not in SHOWING if t[2] in ('DET', 'PRON') else t[2] in ('PROPN', 'NOUN')


def candidates(ss, words):
    """Прилагательные перед существительным курса в Nom/Acc: (фраза, токен, основа, окончание, склонение, падеж, род,
    начало решающего, окончание по таблице)."""
    for s in ss:
        tok = s['tok']
        for i, t in enumerate(tok):
            f = feats(t[3])
            if t[2] != 'ADJ' or f.get('Degree') != 'Pos' or i + 1 >= len(tok) or tok[i + 1][2] != 'NOUN' or f.get('Case') not in ('Nom', 'Acc'):
                continue
            e = ending(t[0], t[1])
            noun = words.get(tok[i + 1][4])
            if not e or not noun or i > 0 and tok[i - 1][2] == 'ADJ':
                continue
            plural = feats(tok[i + 1][3]).get('Number') == 'Plur' or noun.get('number') == 'pl'
            if not plural and len(noun.get('gender') or []) != 1:
                continue
            gn = 'pl' if plural else noun['gender'][0]
            j = i - 1
            while j >= 0 and tok[j][2] == 'ADV':
                j -= 1
            d = decl(tok[j]) if j >= 0 else None
            if j >= 0 and tok[j][2] == 'DET' and d is None:
                continue
            d = d or 'strong'
            # ein во мн. ч. не бывает: «keine», «meine» — смешанное; без артикля — сильное
            yield s, i, e, d, f['Case'], gn, (j if d != 'strong' else i), TABLE[d][f['Case']][gn]


def gaps(ss, words):
    """Пропуски: (фраза, клетка, номер токена, решающее [от, до], поля рамки: right, why, cut — длина основы)."""
    for s, i, (stem, end), d, case, gn, a, want in candidates(ss, words):
        tok = s['tok']
        if want != end or d == 'strong' and gn == 'm' and any(muted(tok, k) for k in range(len(tok)) if k not in (i, i + 1)):
            continue
        yield s, f'adj-{d}', i, (a, i + 1), {'right': end, 'why': WHY[(gn, case)] if gn == 'm' else WHY[gn], 'cut': len(stem)}


def distinct(f):
    """На знакомстве — фразы с разными окончаниями: таблица видна сразу."""
    return f['right']


def share(ss):
    """Доля таблицы окончаний на разметке фраз: у скольких прилагательных окончание по таблице (верно, всего)."""
    import cells
    words = cells.course()
    xs = [want == e[1] for _, _, e, _, _, _, _, want in candidates(ss, words)]
    return sum(xs), len(xs)
