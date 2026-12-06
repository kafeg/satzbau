"""Рамки «ein, mein, dieser» (docs/ex-det.md, cells/det.yaml): пропуск — артикль-слово перед существительным в
Nominativ, кнопки — его формы по роду (buttons: mein, meine; dieser, diese, dieses), ответ — форма из фразы (right).
Клетки — тип слова: det-ein (ein, kein, mein, dein, sein, ihr, unser: у der и das без окончания, у die и мн. ч. -e),
det-dies (dieser, jeder, welcher: окончание как у артикля, -er, -e, -es, мн. ч. -e). Рамка годится, если форма по
таблице (род — по words/, число — по разметке) равна форме во фразе: так отсекаются ошибки разметки и Akkusativ
мужского рода (meinen). Слово — прямо перед существительным курса с одним родом: прилагательное между ними выдало бы
род окончанием. euer нет: основа меняется (euer, eure) — пропуск длиной выдал бы ответ. Общий отбор — tools/cells.py.
"""
ANSWERS = {'form'}
# окончание в Nominativ по роду (pl — мн. ч.); en.wikipedia «German declension», «Adjectival pronouns»
TABLE = {'ein': dict(m='', f='e', n='', pl='e'), 'dies': dict(m='er', f='e', n='es', pl='e')}
STEMS = {'ein': ('ein', 'kein', 'mein', 'dein', 'sein', 'ihr', 'unser'), 'dies': ('dies', 'jed', 'welch')}
# у ein и jed- мн. ч. нет
SINGULAR = ('ein', 'jed')
# вариант правила строкой (cells/det.yaml, why): м. р., ж. р., ср. р., мн. ч.
WHY = {'m': 0, 'f': 1, 'n': 2, 'pl': 3}


def feats(s):
    return dict(x.split('=', 1) for x in s.split('|') if '=' in x)


def split(form):
    """(тип, основа, окончание) по форме или None: meine → (ein, mein, e), dieses → (dies, dies, es)."""
    f = form.lower()
    for kind, stems in STEMS.items():
        for stem in stems:
            end = f[len(stem):]
            if f.startswith(stem) and end in set(TABLE[kind].values()):
                return kind, stem, end
    return None


def candidates(ss, words):
    """Артикль-слова перед существительным курса в Nominativ: (фраза, токен, тип, основа, окончание, род, окончание по
    таблице)."""
    for s in ss:
        tok = s['tok']
        for i, t in enumerate(tok[:-1]):
            if t[2] != 'DET' or feats(t[3]).get('Case') != 'Nom' or tok[i + 1][2] != 'NOUN':
                continue
            x = split(t[0])
            noun = words.get(tok[i + 1][4])
            if not x or not noun:
                continue
            kind, stem, end = x
            plural = feats(tok[i + 1][3]).get('Number') == 'Plur' or noun.get('number') == 'pl'
            if not plural and len(noun.get('gender') or []) != 1:
                continue
            gn = 'pl' if plural else noun['gender'][0]
            if gn == 'pl' and stem in SINGULAR:
                continue
            yield s, i, kind, stem, end, gn, TABLE[kind][gn]


def gaps(ss, words):
    """Пропуски: (фраза, клетка, номер токена, решающее [от, до] — существительное, поля рамки: buttons, right, why)."""
    for s, i, kind, stem, end, gn, want in candidates(ss, words):
        if end != want:
            continue
        ends = ['', 'e'] if kind == 'ein' else ['er', 'e', 'es']
        yield s, f'det-{kind}', i, (i + 1, i + 1), {'buttons': [stem + e for e in ends], 'right': stem + end, 'why': WHY[gn]}


def intro(f):
    """На знакомстве сначала ед. ч.: der, die, das — вся таблица; мн. ч. — в вопросах."""
    return f['why'] == WHY['pl']


def distinct(f):
    """На знакомстве — фразы разного рода: таблица видна сразу."""
    return f['why']


def share(ss):
    """Доля таблицы на разметке фраз: у скольких артикль-слов в Nominativ форма по таблице (верно, всего)."""
    import cells
    words = cells.course()
    xs = [end == want for _, _, _, _, end, _, want in candidates(ss, words)]
    return sum(xs), len(xs)
