"""Рамки «Nominativ или Akkusativ» (docs/ex-case.md, cells/case.yaml): пропуск на форме, которая показывает падеж —
мужской род ед. ч. (der/den, ein/einen, mein/meinen, dieser/diesen) и личные местоимения (ich/mich, du/dich, er/ihn).
Кнопки — две формы того же слова (buttons: Nominativ, Akkusativ). Клетки — правило:
  case-nom       подлежащее или после sein, werden (why 1)
  case-acc       дополнение
  case-acc-prep  после für, ohne, durch, gegen, um
Рамка годится, если форма согласна с разметкой (падеж, род, число дают её) и существительное за артиклем — мужского
рода по words/; ответ один — перед пропуском предлог только с Akkusativ или во фразе нет другого Nominativ/Akkusativ с
формой, которая падеж не показывает (die, das, eine, sie, es, имя, существительное без артикля: «___ Hund beißt die
Katze» — верны оба), кроме es gibt; есть глагол (без него падеж не из чего вывести), кроме пропуска после предлога.
Не берём возвратные (Ich freue mich; mich при ich, dich при du), местоимение-подлежащее в начале фразы («Ich fahre» —
форма глагола уже называет лицо), uns и euch (та же форма в Dativ, разметка путает), «was für». Общий отбор —
tools/cells.py.
"""
ANSWERS = {'nom', 'acc'}
ACC_PREP = {'für', 'ohne', 'durch', 'gegen', 'um'}
# ед. ч. мужского рода и личные местоимения: Nominativ → Akkusativ
DET_PAIRS = {'der': 'den', 'ein': 'einen', 'kein': 'keinen', 'mein': 'meinen', 'dein': 'deinen', 'sein': 'seinen',
             'ihr': 'ihren', 'unser': 'unseren', 'euer': 'euren', 'dieser': 'diesen', 'jeder': 'jeden', 'welcher': 'welchen'}
PRON_PAIRS = {'ich': 'mich', 'du': 'dich', 'er': 'ihn', 'wir': 'uns', 'ihr': 'euch'}
NOM_OF = {v: k for k, v in {**DET_PAIRS, **PRON_PAIRS}.items()}
SHOWING = set(DET_PAIRS) | set(PRON_PAIRS) | set(NOM_OF) | {'wer', 'wen', 'man'}


def feats(s):
    return dict(x.split('=', 1) for x in s.split('|') if '=' in x)


def gap(tok, i, nouns):
    """Пропуск на токене i: (вид, падеж, пара форм, последний токен группы) или None."""
    t, f = tok[i], feats(tok[i][3])
    w, case = t[0].lower(), f.get('Case')
    if case not in ('Nom', 'Acc'):
        return None
    if t[2] == 'PRON' and f.get('PronType') == 'Prs':
        nom = w if w in PRON_PAIRS else NOM_OF.get(w)
        if nom not in PRON_PAIRS or (w == nom) != (case == 'Nom') or w in ('uns', 'euch') or f.get('Reflex') == 'Yes':
            return None
        if w == 'ihr' and f.get('Person') != '2' or w in ('mich', 'dich') and any(x[0].lower() == nom for x in tok):
            return None
        return 'pron', case, [nom, PRON_PAIRS[nom]], i
    if t[2] != 'DET' or f.get('Gender') != 'Masc' or f.get('Number') != 'Sing':
        return None
    nom = w if w in DET_PAIRS else NOM_OF.get(w)
    if nom not in DET_PAIRS or (w == nom) != (case == 'Nom'):
        return None
    j = next((j for j in range(i + 1, len(tok)) if tok[j][2] not in ('ADJ', 'ADV', 'NUM')), None)
    if j is None or tok[j][2] != 'NOUN' or nouns.get(tok[j][4]) != ['m'] or feats(tok[j][3]).get('Case', case) != case:
        return None
    return 'det', case, [nom, DET_PAIRS[nom]], j


def muted(tok, k):
    """Nominativ или Akkusativ, а форма падеж не показывает (die, das, eine, sie, es, имя, существительное без артикля);
    после предлога падеж решает он."""
    t = tok[k]
    if feats(t[3]).get('Case') not in ('Nom', 'Acc') or k > 0 and tok[k - 1][2] == 'ADP' \
            or k > 1 and tok[k - 1][2] == 'DET' and tok[k - 2][2] == 'ADP':
        return False
    if t[2] in ('DET', 'PRON'):
        return t[0].lower() not in SHOWING
    return t[2] in ('PROPN', 'NOUN')


def gaps(ss, words):
    """Пропуски: (фраза, клетка, номер токена-пропуска, решающее [от, до], доп. поля рамки: buttons, why)."""
    nouns = {i: w.get('gender') for i, w in words.items() if w.get('gender') is not None}
    for s in ss:
        tok = s['tok']
        verbs = [k for k, t in enumerate(tok) if t[2] in ('VERB', 'AUX')]
        for i in range(len(tok)):
            g = gap(tok, i, nouns)
            if not g:
                continue
            kind, case, pair, last = g
            prep = case == 'Acc' and i > 0 and tok[i - 1][0].lower() in ACC_PREP and not (i > 1 and tok[i - 2][0].lower() == 'was')
            if not prep and not verbs or kind == 'pron' and case == 'Nom' and all(k > i for k in verbs):
                continue
            rest = [t for k, t in enumerate(tok) if not i <= k <= last]
            es_gibt = case == 'Acc' and any(t[0].lower() == 'es' for t in rest) and any(t[1] == 'geben' for t in rest)
            if not prep and not es_gibt and any(muted(tok, k) for k in range(len(tok)) if not i <= k <= last):
                continue
            cell = 'case-nom' if case == 'Nom' else 'case-acc-prep' if prep else 'case-acc'
            # после sein, werden: подлежащее стоит раньше глагола, пропуск — после него
            sein = case == 'Nom' and any(tok[k][1] in ('sein', 'werden') and k < i and any(
                feats(x[3]).get('Case') == 'Nom' for x in tok[:k]) for k in verbs)
            yield s, cell, i, (i - 1 if prep else i, last), {'buttons': pair, 'why': int(sein)}


def intro(f):
    """На знакомстве — сначала артикль с существительным: на нём видно, что меняется (der → den)."""
    return ' ' not in f['text']


def share(ss):
    """Доля правила «после für, ohne, durch, gegen, um — Akkusativ» на разметке фраз: (верно, всего)."""
    ok = n = 0
    for s in ss:
        tok = s['tok']
        for i in range(1, len(tok)):
            c, p = feats(tok[i][3]).get('Case'), tok[i - 1][0].lower()
            if p in ACC_PREP and tok[i - 1][2] == 'ADP' and tok[i][2] in ('DET', 'PRON') and c \
                    and not (i > 1 and tok[i - 2][0].lower() == 'was') and not (p == 'um' and any(t[0] == 'zu' for t in tok[i:])):
                n += 1
                ok += c == 'Acc'
    return ok, n
