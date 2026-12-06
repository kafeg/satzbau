"""Фраза для пропуска (docs/app.md, «Подача»): подача «во фразе» спрашивает поле слова пропуском в настоящей фразе.

Таблица GAPS — «поле → часть речи и как найти пропуск»: функция (слово, фраза, формы глаголов) → номер
токена-пропуска или None. Поле с лицом — pres:2s: Präsens во втором лице ед. ч.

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
артикль, прилагательное во множественном того же падежа («die Fenster», «drei Lehrer»; в «fahren alle Ski» alle —
подлежащее: падеж другой).

Präsens по лицу: пропуск — токен этой записи в Präsens с этим лицом (по разметке, и форма — из pres записи), а лицо
видно по местоимению-подлежащему прямо перед или после пропуска: ich, du, er/es/man, wir, ihr, Sie не в начале
предложения (там это и sie). sie не берём — она и 3 л. ед. ч., и мн. ч.: форма в пропуске не однозначна. Imperativ не подходит: «Bitte iss
etwas!» — без подлежащего, а «Lesen Sie weiter!», «Fahren wir!» разметка путает с Präsens — глагол первым в
предложении (в начале фразы, после знака или bitte), подлежащее за ним, и это не вопрос. Глагол во фразе один раз, и ни один другой токен не равен
форме Präsens этого глагола — иначе он выдал бы ответ. Präteritum по лицу (past:2s) — так же, формы из past записи, и
только у глаголов, у которых его спрашиваем (tools/past.py): «Wo ___ du gestern?».

Вторая часть рамки (second) — подчёркнута во фразе: у отделяемого пропуск — основа («Wann ___ du auf?»), а приставка —
токен после пропуска, ровно один, в конце предложения (дальше знак или конец фразы); без неё фраза не годится
(придаточное «…, weil er aufsteht»). У модального (ich = er: kann, möchte — то же условие, что у метки в приложении)
— инфинитив в конце предложения, если он есть: среди одинаково простых такие фразы — первыми (rank), но и без него
фраза годится («Magst du es?»).

Imperativ по лицу (imp:du, imp:ihr, imp:Sie): пропуск — токен этой записи, форма — первое слово Imperativ этого лица из
записи; глагол первым в предложении (в начале, после . ! ? : ;, открывающей кавычки или после bitte в начале; после запятой и
закрывающей кавычки — нет: там глагол второй — «Wenn …, bekommt man», «"chat" bedeutet „Katze“»), не вопрос; у Sie сразу за ним Sie, у du и ihr сразу за ним нет подлежащего (du, ihr, Sie,
wir, Nom-местоимение или существительное: «Kommt Tom?»). Разметке наклонения не верим (у Sie она всегда Ind): отбор по
форме и месту. У отделяемого приставка — один токен в конце предложения (second). Глагол во фразе один раз, и других его
форм во фразе нет; haben, sein, werden — в своём значении (helper). Кому — du или ihr — по фразе не видно: приложение
пишет над фразой.

Perfekt (perf:aux, perf:pp): фраза с Perfekt глагола (perfekt) — одна форма haben или sein в Präsens (Ind) и Partizip II
глагола из pp (не равный инфинитиву), глагол один раз (aux sein у самого sein не в счёт); в главном предложении Partizip II
последний, в придаточном aux сразу после него; без werden (пассив, будущее), инфинитива и другого причастия; aux фразы —
из aux глагола: «ist geöffnet» у глагола с haben — Zustandspassiv. Модальных нет (Ersatzinfinitiv). Пропуск — основной
aux (кнопками; Partizip II подчёркнут сам: тот же word_id) или основной Partizip II (письмом).

haben, sein, werden — только в своём значении (helper): во фразе нет Partizip II и Infinitiv другого глагола. «Ich habe
zugenommen», «Du wirst duschen», «Er ist gefahren» спрашивали бы вспомогательный глагол, а на карточке — «иметь»,
«становиться», «быть». То же правило у примера (tools/examples.py).

Порядок: сначала русский перевод человека, потом любой русский; потом проще — самое редкое слово фразы
(сущ. и глаголы, по freq слов базы, слово не из базы — редкое; спрашиваемое слово не считается); потом Tatoeba, потом короче.
"""
from past import SPOKEN

ART = {'m': 'Der', 'f': 'Die', 'n': 'Das'}
GIVES = {'er', 'ihn', 'ihm', 'sie', 'es', 'sein', 'seine', 'seinen', 'seinem', 'seiner', 'seines',
         'ihr', 'ihre', 'ihren', 'ihrem', 'ihrer', 'ihres', 'dessen', 'deren'}
RELATIVE = {'der', 'die', 'das', 'dem', 'den', 'des'}


def gender_gap(word, s, verbs: set[str] | frozenset[str] = frozenset()):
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
    for xs in verb.get('pres', []) + verb.get('imp', []) + verb.get('past', []) + [verb.get('pp', [])]:
        out.update(x.split(' ')[0].lower() for x in xs)
    return out


def plural_gap(word, s, verbs: set[str] | frozenset[str] = frozenset()):
    """Номер токена-пропуска во фразе s для множественного слова word или None; verbs — verb_forms всех глаголов."""
    tok = s['tok']
    forms = word.get('plural') or []
    if not forms or len(tok) < 3:
        return None
    main = forms[0]
    i = _once(word, tok)
    if i is None:
        return None
    text, _, upos, morph, _ = tok[i]
    if upos != 'NOUN' or 'Number=Plur' not in morph or text != main:
        return None
    if (i == 0 or tok[i - 1][2] == 'PUNCT') and text.lower() in verbs:
        return None
    before = tok[i - 1] if i > 0 else None
    if before and before[2] == 'DET' and 'Number=Sing' in before[3]:
        return None
    if text == word['lemma'] and not (before and (before[2] == 'NUM' or (
            before[2] in ('DET', 'ADJ') and 'Number=Plur' in before[3] and _same_case(before[3], morph)))):
        return None
    ends = tuple(f.lower() for f in forms)
    if any(t[0].lower().endswith(ends) for k, t in enumerate(tok) if k != i):
        return None
    return i


def _once(word, tok):
    """Номер токена слова, если оно во фразе ровно один раз, иначе None: второй раз выдал бы ответ."""
    mine = [i for i, t in enumerate(tok) if t[4] == word['id']]
    return mine[0] if len(mine) == 1 else None


def _feat(morph, name):
    return next((x.split('=', 1)[1] for x in morph.split('|') if x.startswith(name + '=')), None)


def feats(morph):
    """Признаки токена словарём: {'Mood': 'Ind', …}."""
    return dict(x.split('=', 1) for x in morph.split('|') if '=' in x)


# глаголы, которые бывают вспомогательными: во фразе с Partizip II или Infinitiv они — не в значении с карточки
HELPERS = {'haben', 'sein', 'werden'}


def helper(word, tok):
    """У haben, sein, werden во фразе Partizip II или Infinitiv другого глагола: вспомогательное употребление."""
    return word['lemma'] in HELPERS and any(_feat(t[3], 'VerbForm') in ('Part', 'Inf') and t[4] != word['id'] for t in tok)


def _same_case(a, b):
    """Падеж у обоих токенов совпадает (или у одного не размечен)."""
    x, y = _feat(a, 'Case'), _feat(b, 'Case')
    return not x or not y or x == y


PERSONS = ('1s', '2s', '3s', '1p', '2p', '3p')
# местоимение-подлежащее, по которому видно лицо; sie — и 3 л. ед. ч., и мн. ч.: не берём
SUBJECT = {'1s': {'ich'}, '2s': {'du'}, '3s': {'er', 'es', 'man'}, '1p': {'wir'}, '2p': {'ihr'}, '3p': {'Sie'}}
# после них начинается предложение: Sie там может быть и sie
OPEN = {'.', '!', '?', ':', ';', '„', '“', '"', '«', '»', '–', '-'}


END = {'.', '!', '?', ',', ';', ':'}


def modal(word):
    """ich и er — одна форма (kann, möchte, weiß): Präteritopräsens, как модальные (de.wikipedia «Modalverb»)."""
    pres = word.get('pres') or []
    return len(pres) == 6 and bool(pres[0]) and pres[0][0].split(' ')[0] == (pres[2] or [''])[0].split(' ')[0]


def second(word, tok, i):
    """Номер второй части рамки после пропуска i или None: приставка отделяемого или инфинитив модального; она одна
    и стоит в конце предложения."""
    if word.get('sep'):
        prt = ' '.join(word['pres'][2][0].split(' ')[1:]) if word['pres'][2] else ''
        hits = [k for k in range(i + 1, len(tok)) if tok[k][0] == prt]
    elif modal(word):
        hits = [k for k in range(i + 1, len(tok)) if tok[k][2] in ('VERB', 'AUX') and _feat(tok[k][3], 'VerbForm') == 'Inf']
    else:
        return None
    if len(hits) != 1:
        return None
    k = hits[0]
    return k if k + 1 == len(tok) or tok[k + 1][0] in END else None


TENSE = {'pres': 'Pres', 'past': 'Past'}


def cells_of(word, x):
    """Клетки (время, лицо) глагола с этой формой: warst — только (past, 2s), war — (past, 1s) и (past, 3s), warte —
    (pres, 1s) и Imperativ du."""
    cells = [(f, q, xs) for f in TENSE for q, xs in zip(PERSONS, word.get(f) or [])] + \
        [('imp', q, xs) for q, xs in zip(IMP, word.get('imp') or [])]
    return {(f, q) for f, q, xs in cells if x in [y.split(' ')[0] for y in xs]}


def finite(word, field, p, text, morph):
    """Токен — форма лица p в этом времени: форма записи этого лица; по разметке — изъявительное, личная форма, это
    лицо и число; время — по разметке или по форме, если она однозначна (только в этой клетке: spaCy размечает
    warst, wart как Präsens)."""
    cs = cells_of(word, text)
    if (field, p) not in cs or (_feat(morph, 'VerbForm'), _feat(morph, 'Mood'), _feat(morph, 'Person'), _feat(morph, 'Number')) != \
            ('Fin', 'Ind', p[0], 'Sing' if p[1] == 's' else 'Plur'):
        return False
    return cs == {(field, p)} or _feat(morph, 'Tense') == TENSE[field]


def finite_gap(field, p):
    """Пропуск формы лица p в Präsens (field pres) или Präteritum (past); Präteritum — только у глаголов, у которых его
    спрашиваем (tools/past.py)."""
    def gap(word, s, verbs: set[str] | frozenset[str] = frozenset()):
        """Номер токена-пропуска во фразе s для формы лица p глагола word или None."""
        tok = s['tok']
        if len(tok) < 3 or helper(word, tok) or field == 'past' and word['lemma'] not in SPOKEN:
            return None
        i = _once(word, tok)
        if i is None:
            return None
        text, _, upos, morph, _ = tok[i]
        if upos not in ('VERB', 'AUX') or not finite(word, field, p, text if i else text[0].lower() + text[1:], morph):
            return None
        forms = {x.split(' ')[0] for xs in word[field] for x in xs}
        if word.get('sep') and second(word, tok, i) is None:
            return None
        if any(t[0].lower() in {f.lower() for f in forms} for k, t in enumerate(tok) if k != i):
            return None
        subj = [k for k in (i - 1, i + 1) if 0 <= k < len(tok) and tok[k][2] == 'PRON' and _feat(tok[k][3], 'Case') in (None, 'Nom')
                and (tok[k][0] if k else tok[k][0].lower()) in SUBJECT[p] and not (p == '3p' and (k == 0 or tok[k - 1][0] in OPEN))]
        first = i == 0 or tok[i - 1][2] == 'PUNCT' or tok[i - 1][0].lower() == 'bitte'
        if subj == [i + 1] and first and tok[-1][0] != '?':
            return None
        return i if subj else None
    return gap


IMP = ('du', 'ihr', 'Sie')
# после них начинается предложение; кавычка и тире — только открывающие: в начале или после такого знака
# («"chat" bedeutet» — закрывающая, глагол там второй)
STOP = {'.', '!', '?', ':', ';'}
OPENS = {'„', '“', '"', '«', '»', '–', '-'}


def starts(tok, i):
    """Токен i — первый в предложении: в начале фразы, после . ! ? : ; или после открывающей кавычки, тире."""
    if i == 0 or tok[i - 1][0] in STOP:
        return True
    return tok[i - 1][0] in OPENS and starts(tok, i - 1) and (i - 1 == 0 or tok[i - 2][0] in STOP)


def imp_gap(p):
    def gap(word, s, verbs: set[str] | frozenset[str] = frozenset()):
        """Номер токена-пропуска во фразе s для Imperativ лица p глагола word или None."""
        tok = s['tok']
        forms = (word.get('imp') or [[], [], []])[IMP.index(p)]
        if len(tok) < 2 or not forms or tok[-1][0] == '?' or helper(word, tok):
            return None
        i = _once(word, tok)
        if i is None:
            return None
        text = tok[i][0]
        if not starts(tok, i - 1 if i and tok[i - 1][0].lower() == 'bitte' else i):
            return None
        low = text[0].lower() + text[1:]
        if low not in {f.split(' ')[0] for f in forms}:
            return None
        nxt = tok[i + 1] if i + 1 < len(tok) else None
        if p == 'Sie' and (not nxt or nxt[0] != 'Sie'):
            return None
        if p != 'Sie' and nxt and (nxt[0] in ('du', 'ihr', 'Sie', 'wir') or (_feat(nxt[3], 'Case') == 'Nom' and nxt[2] in ('PRON', 'NOUN', 'PROPN'))):
            return None
        if word.get('sep') and second(word, tok, i) is None:
            return None
        other = {f.lower() for f in verb_forms(word)} - {low.lower()}
        if any(t[0].lower() in other for k, t in enumerate(tok) if k != i):
            return None
        return i
    return gap


# формы haben и sein в Präsens: какой вспомогательный во фразе; кнопки во фразе — та же форма другого
AUX = {'haben': ('habe', 'hast', 'hat', 'haben', 'habt'), 'sein': ('bin', 'bist', 'ist', 'sind', 'seid')}
FORM_AUX = {f: a for a, fs in AUX.items() for f in fs}


def participles(word):
    """Partizip II глагола в Perfekt: без формы, равной инфинитиву (Ersatzinfinitiv: hat … sehen)."""
    return [p for p in word.get('pp') or [] if p != word['lemma']]


def perfekt(word, tok):
    """(номер aux, номер Partizip II) — Perfekt глагола word во фразе, иначе None (docs/ex-perf.md, «Во фразе»)."""
    if modal(word) or not participles(word) or not word.get('aux'):
        return None
    pps = [i for i, t in enumerate(tok) if t[4] == word['id'] and _feat(t[3], 'VerbForm') == 'Part' and t[0] in participles(word)]
    if len(pps) != 1:
        return None
    i = pps[0]
    if any(_feat(t[3], 'VerbForm') in ('Part', 'Inf') and t[2] in ('VERB', 'AUX') for k, t in enumerate(tok) if k != i):
        return None
    if any(t[1] == 'werden' for k, t in enumerate(tok) if k != i):
        return None
    auxes = [j for j, t in enumerate(tok) if t[1] in AUX and _feat(t[3], 'Tense') == 'Pres' and _feat(t[3], 'Mood') == 'Ind'
             and (t[0] if j else t[0].lower()) in FORM_AUX]
    if len(auxes) != 1:
        return None
    j = auxes[0]
    if tok[j][1] not in word['aux'] or any(t[4] == word['id'] for k, t in enumerate(tok) if k not in (i, j)):
        return None
    if j < i:
        return (j, i) if i + 1 == len(tok) or tok[i + 1][0] in END else None
    return (j, i) if j == i + 1 else None


def perf_gap(part):
    def gap(word, s, verbs: set[str] | frozenset[str] = frozenset()):
        """Номер токена-пропуска во фразе s для Perfekt глагола word: aux (основной) или Partizip II (основной)."""
        hit = perfekt(word, s['tok'])
        if hit is None:
            return None
        j, i = hit
        if part == 'aux':
            return j if s['tok'][j][1] == word['aux'][0] else None
        return i if s['tok'][i][0] == participles(word)[0] else None
    return gap


# поле → (часть речи, как найти пропуск)
GAPS = {'gender': ('noun', gender_gap), 'plural': ('noun', plural_gap), **{f'{f}:{p}': ('verb', finite_gap(f, p)) for f in TENSE for p in PERSONS},
        **{f'imp:{p}': ('verb', imp_gap(p)) for p in IMP}, 'perf:aux': ('verb', perf_gap('aux')), 'perf:pp': ('verb', perf_gap('pp'))}


RARE = 60000


def limits(words):
    """Уровень → порог простоты: частотность, чаще которой три четверти слов этого уровня (A1 ≈ 8000)."""
    by = {}
    for w in words:
        if w.get('freq') and w.get('level'):
            by.setdefault(w['level'], []).append(w['freq'])
    return {lv: sorted(xs)[3 * len(xs) // 4] for lv, xs in by.items()}


def rank(s, freq=None, word=None, limit=None, loose=False):
    """Чем меньше, тем лучше: есть русский; простота по уровню слова — самое редкое другое существительное или глагол
    в пределах limit, до двух limit, дальше (мягко: на ступень, а не запрет); рамка целиком (loose — у модального нет
    инфинитива в конце); перевод человека; проще; Tatoeba; короче.
    freq — id слова → freq; limit — порог уровня спрашиваемого слова (limits), без него — ступени нет."""
    ru = s.get('ru')
    freq = freq or {}
    hard = max((freq.get(t[4]) or RARE for t in s['tok'] if t[2] in ('NOUN', 'VERB') and t[4] != word), default=0)
    over = 0 if limit is None or hard <= limit else 1 if hard <= 2 * limit else 2
    return (not ru, over, loose, not (ru and str(s.get('ru_by', '')).startswith('tatoeba:')), hard,
            not str(s.get('id', '')).startswith('t:'), len(s['tok']))
