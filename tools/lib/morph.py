"""Разметка токена фразы → клетка формы глагола: одно место для импорта фраз и для проверки.

Токен — [текст, лемма, UPOS, морфология «Mood=Ind|Number=Sing|…», id записи] (docs/data-model.md, «Фраза»).
"""
from srcs import PAST, PERSONS

# лицо и число разметки → клетка Präsens в записи глагола (pres: ich, du, er, wir, ihr, sie)
SLOT = {('1', 'Sing'): '1s', ('2', 'Sing'): '2s', ('3', 'Sing'): '3s', ('1', 'Plur'): '1p', ('2', 'Plur'): '2p', ('3', 'Plur'): '3p'}


def feats(s):
    """Признаки токена словарём: {'Mood': 'Ind', …}."""
    return dict(x.split('=', 1) for x in s.split('|') if '=' in x)


class Morph(dict):
    """Морфология из строки разметки «Case=Nom|Number=Sing» с тем же get, что у spaCy (список значений)."""
    def __init__(self, s):
        super().__init__(kv.split('=', 1) for kv in str(s).split('|') if '=' in kv)

    def get(self, k):
        v = dict.get(self, k)
        return v.split(',') if v else []


def one(m, k):
    return (m.get(k) or [None])[0]


def cell(morph):
    """Клетка формы по разметке: лицо Präsens (1s…3p), Präteritum (past1s…past3p), 'pp', 'du'/'ihr' (Imperativ),
    'imp' (Imperativ без числа) или None (инфинитив)."""
    m = morph if isinstance(morph, Morph) else Morph(morph)
    if one(m, 'Mood') == 'Ind' and one(m, 'Tense') in ('Pres', 'Past'):
        s = SLOT.get((one(m, 'Person'), one(m, 'Number')))
        return s and ('past' + s if one(m, 'Tense') == 'Past' else s)
    if one(m, 'VerbForm') == 'Part':
        return 'pp'
    if one(m, 'Mood') == 'Imp':
        return {'Sing': 'du', 'Plur': 'ihr'}.get(one(m, 'Number'), 'imp')
    return None


def has_form(w, key, field):
    """Есть ли у записи глагола форма key в клетке field (None — в любой)."""
    if field in PERSONS:
        return key in w['pres'][PERSONS.index(field)]
    if field in PAST:
        return key in w['past'][PAST.index(field)]
    if field == 'pp':
        return key in w['pp']
    if field in ('du', 'ihr'):
        return key in w['imp'][0 if field == 'du' else 1]
    if field == 'imp':
        return any(key in xs for xs in w['imp'])
    return True


def verb_key(text, i, particle):
    """Форма глагола во фразе, как в words/verbs: строчная в начале фразы, приставка в конце (stehe auf)."""
    w = text if i else text[0].lower() + text[1:]
    return w + (' ' + particle if particle else '')


def particle(w, text):
    """Приставка отделяемого глагола w для токена: «stehe» → auf, «mache» → «wieder gut» (macht wieder gut);
    «aufgestanden», «aufstehen», «wiedergutmachen» — нет."""
    if not w.get('sep') or not w['pres'][2]:
        return None
    prt = w['pres'][2][0].split()[1:]
    return None if text.lower().startswith(''.join(prt)) else ' '.join(prt)



# возвратное местоимение подлежащего: ich … mich, du … dich (и Imperativ: beeil dich), er/sie/es/sie … sich;
# дательное у ich и du — mir, dir (ich höre mir das an)
REFLEXIVE = {'1s': 'mich', '2s': 'dich', '3s': 'sich', '1p': 'uns', '2p': 'euch', '3p': 'sich'}
DATIVE = {'1s': 'mir', '2s': 'dir'}


def slots(tok):
    """Лицо каждой личной формы фразы (и Imperativ: du, ihr)."""
    for t in tok:
        if t[2] not in ('VERB', 'AUX'):
            continue
        m = Morph(t[3])
        if one(m, 'VerbForm') == 'Fin' and one(m, 'Mood') in ('Ind', 'Sub'):
            slot = SLOT.get((one(m, 'Person'), one(m, 'Number')))
        elif one(m, 'Mood') == 'Imp':
            slot = {'Sing': '2s', 'Plur': '2p'}.get(one(m, 'Number'))
        else:
            continue
        if slot:
            yield slot


def reflexive(tok):
    """Во фразе возвратное местоимение: sich (или Reflex=Yes в разметке) либо mich, dich, uns, euch того лица, что у
    личной формы глагола фразы. «Er sieht mich» — не возвратное: mich не его лица."""
    words = {t[0].lower() for t in tok}
    if 'sich' in words or any('Reflex=Yes' in t[3] for t in tok):
        return True
    return any(REFLEXIVE[s] in words for s in slots(tok))


def reflexive_case(tok):
    """Падеж возвратного у ich и du: 'acc' (ich freue mich), 'dat' (ich höre mir … an) или None — там, где падеж виден
    (у sich, uns, euch он не виден)."""
    words = {t[0].lower() for t in tok}
    for s in slots(tok):
        if s in DATIVE and DATIVE[s] in words:
            return 'dat'
        if s in DATIVE and REFLEXIVE[s] in words:
            return 'acc'
    return None
