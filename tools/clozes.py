"""Фраза для пропуска (docs/app.md, «Подача»): подача «во фразе» спрашивает поле слова пропуском в настоящей фразе.

Таблица GAPS — «поле → как найти пропуск»: функция (слово, фраза, формы глаголов) → номер токена-пропуска или None.

Род: слово стоит первым с определённым артиклем в единственном числе. Тогда артикль равен роду,
и проверка однозначна без разметки падежа: «Der Frau» (дательный) и «Die Tische» (множественное)
отсекаются сами. Фраза не должна выдавать род: без er, sie, es, sein, ihr, без местоимений с родом
в разметке (meiner, keiner, относительные der, die, das) и без того же слова ещё раз.

Множественное: пропуск — само слово во множественном (Number=Plur) ровно в основной форме (plural[0]): по ней
разбор и правило; дательное «Kindern» и вторая форма («Praktiken» у Praxis) не подходят. Фраза не должна выдавать
форму: слово один раз, и ни один другой токен не кончается этой формой (Hausaufgaben выдало бы Aufgaben). С
заглавной в начале фразы или после знака препинания — только если это не форма глагола: «Grüße deine Eltern.»,
«Gefahren bin ich.» — глагол, а не множественное. Артикль единственного числа прямо перед формой («ein Häfen») —
ошибка фразы или разметки. Форма равна единственному числу (Fenster, Ski) — множественное видно только по
разметке, а она ошибается («Fenster oder Gang?»): берём, только если прямо перед формой числительное или
артикль, прилагательное во множественном («die Fenster», «drei Lehrer»).

Порядок: сначала русский перевод человека, потом любой русский; потом проще — самое редкое слово фразы
(сущ. и глаголы, по freq слов базы, слово не из базы — редкое; спрашиваемое слово не считается); потом Tatoeba, потом короче.
"""
ART = {'m': 'Der', 'f': 'Die', 'n': 'Das'}
GIVES = {'er', 'ihn', 'ihm', 'sie', 'es', 'sein', 'seine', 'seinen', 'seinem', 'seiner', 'seines',
         'ihr', 'ihre', 'ihren', 'ihrem', 'ihrer', 'ihres', 'dessen', 'deren'}
RELATIVE = {'der', 'die', 'das', 'dem', 'den', 'des'}


def gender_gap(word, s, verbs=frozenset()):
    """Номер токена-пропуска во фразе s для рода слова word или None."""
    tok = s['tok']
    if len(word['gender']) != 1 or len(tok) < 3:
        return None
    art, noun = tok[0], tok[1]
    if art[0] != ART[word['gender'][0]] or noun[4] != word['id'] or noun[0] != word['lemma'] or 'Number=Plur' in noun[3]:
        return None
    for text, _, upos, morph, ref in tok[2:]:
        low = text.lower()
        if low in GIVES or ref == word['id'] or text == word['lemma'] or (upos == 'PRON' and (low in RELATIVE or 'Gender=' in morph)):
            return None
    return 0


def verb_forms(verb):
    """Формы глагола в нижнем регистре, первым словом: инфинитив, Präsens, Imperativ, Präteritum, Partizip II
    («grüße», «antworten», «gefahren»)."""
    out = {verb['lemma'].lower()}
    for xs in verb.get('pres', []) + verb.get('imp', []) + [verb.get('past', []), verb.get('pp', [])]:
        out.update(x.split(' ')[0].lower() for x in xs)
    return out


def plural_gap(word, s, verbs=frozenset()):
    """Номер токена-пропуска во фразе s для множественного слова word или None; verbs — verb_forms всех глаголов."""
    tok = s['tok']
    forms = word.get('plural') or []
    if not forms or len(tok) < 3:
        return None
    main = forms[0]
    mine = [i for i, t in enumerate(tok) if t[4] == word['id']]
    if len(mine) != 1:
        return None
    i = mine[0]
    text, _, upos, morph, _ = tok[i]
    if upos != 'NOUN' or 'Number=Plur' not in morph or text != main:
        return None
    if (i == 0 or tok[i - 1][2] == 'PUNCT') and text.lower() in verbs:
        return None
    before = tok[i - 1] if i > 0 else None
    if before and before[2] == 'DET' and 'Number=Sing' in before[3]:
        return None
    if text == word['lemma'] and not (before and (before[2] == 'NUM' or (before[2] in ('DET', 'ADJ') and 'Number=Plur' in before[3]))):
        return None
    ends = tuple(f.lower() for f in forms)
    if any(t[0].lower().endswith(ends) for k, t in enumerate(tok) if k != i):
        return None
    return i


GAPS = {'gender': gender_gap, 'plural': plural_gap}


RARE = 60000


def rank(s, freq=None, word=None):
    """Чем меньше, тем лучше: русский перевод человека, любой русский, проще, Tatoeba, короче. freq — id слова → freq."""
    ru = s.get('ru')
    freq = freq or {}
    hard = max((freq.get(t[4]) or RARE for t in s['tok'] if t[2] in ('NOUN', 'VERB') and t[4] != word), default=0)
    return (not (ru and str(s.get('ru_by', '')).startswith('tatoeba:')), not ru, hard,
            not str(s.get('id', '')).startswith('t:'), len(s['tok']))
