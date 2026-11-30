"""Фраза для пропуска (docs/app.md, «Подача»): подача «во фразе» спрашивает поле слова пропуском в настоящей фразе.

Таблица GAPS — «поле → часть речи и как найти пропуск»: функция (слово, фраза, формы глаголов) → номер
токена-пропуска или None. Поле с лицом — pres:2s: Präsens во втором лице ед. ч.

Род: слово стоит первым с определённым артиклем в единственном числе. Тогда артикль равен роду,
и проверка однозначна без разметки падежа: «Der Frau» (дательный) и «Die Tische» (множественное)
отсекаются сами. Фраза не должна выдавать род: без er, sie, es, sein, ihr, без местоимений с родом
в разметке (meiner, keiner, относительные der, die, das), без того же слова ещё раз и без существительного, которое
кончается этим словом (Glück → das Unglück, Platz → der Marktplatz).

Множественное: пропуск — само слово во множественном (Number=Plur) ровно в основной форме (plural[0]): по ней
разбор и правило; дательное «Kindern» и вторая форма («Praktiken» у Praxis) не подходят. Фраза не должна выдавать
форму: слово один раз, и ни один другой токен не кончается этой формой (Hausaufgaben выдало бы Aufgaben). С
заглавной в начале фразы или после знака препинания — только если это не форма глагола: «Grüße deine Eltern.»,
«Gefahren bin ich.» — глагол, а не множественное. Артикль единственного числа прямо перед формой («ein Häfen») —
ошибка фразы или разметки. Форма равна единственному числу (Fenster, Ski) — множественное видно только по
разметке, а она ошибается («Fenster oder Gang?»): берём, только если прямо перед формой числительное или
артикль во множественном того же падежа («die Fenster», «drei Lehrer»; в «fahren alle Ski» alle — подлежащее: падеж
другой). Прилагательного мало: «Teure Essen» читается как ед. ч.

Präsens по лицу: пропуск — токен этой записи в Präsens с этим лицом (по разметке, и форма — из pres записи), а лицо
видно по местоимению-подлежащему прямо перед или после пропуска: ich, du, er/es/man, wir, ihr, Sie не в начале
предложения (там это и sie). sie не берём — она и 3 л. ед. ч., и мн. ч.: форма в пропуске не однозначна. Imperativ не подходит: «Bitte iss
etwas!» — без подлежащего, а «Lesen Sie weiter!», «Fahren wir!» разметка путает с Präsens — глагол первым в
предложении (в начале фразы, после знака или bitte), подлежащее за ним, и это не вопрос. Глагол во фразе один раз, и ни один другой токен не равен
форме Präsens этого глагола — иначе он выдал бы ответ. У отделяемого пропуска нет: на кнопках форма целиком
(«stehst auf»), а в пропуск встала бы только её первая часть («Er ___ um 7 Uhr auf.»).

haben, sein, werden — только в своём значении (helper): во фразе нет Partizip II и Infinitiv другого глагола. «Ich habe
zugenommen», «Du wirst duschen», «Er ist gefahren» спрашивали бы вспомогательный глагол, а на карточке — «иметь»,
«становиться», «быть». То же правило у примера (tools/examples.py).

Фразы о насилии и сексе (HARSH — по лемме или токену) не берём ни для пропуска, ни для примера — тренажёр для всех;
если само слово из этой темы (töten, Mörder) — берём: иначе у него не будет фраз.

Порядок: сначала русский перевод человека, потом любой русский; потом проще — самое редкое слово фразы
(сущ. и глаголы, по freq слов базы, слово не из базы — редкое; спрашиваемое слово не считается); потом Tatoeba, потом короче.
"""
import re

ART = {'m': 'Der', 'f': 'Die', 'n': 'Das'}
GIVES = {'er', 'ihn', 'ihm', 'sie', 'es', 'sein', 'seine', 'seinen', 'seinem', 'seiner', 'seines',
         'ihr', 'ihre', 'ihren', 'ihrem', 'ihrer', 'ihres', 'dessen', 'deren'}
RELATIVE = {'der', 'die', 'das', 'dem', 'den', 'des'}


# насилие и секс — по началу или части слова (getötet, Selbstmord); не vergleichen (leiche), не verschossen (влюблён)
HARSH = re.compile(r'(?<![a-zäöüß])(sex|leiche)|belästig|vergewaltig|töt|mord|(?<!v)erschieß|(?<!v)erschoss|umbring|umgebracht|'
                   r'erstech|erstoch|erwürg|folter')


def harsh(word, s):
    """Фраза s о насилии или сексе, а слово word не из этой темы: такую фразу не показываем."""
    if HARSH.search(word['lemma'].lower()):
        return False
    return any(HARSH.search(x.lower()) for t in s['tok'] for x in (t[0], t[1] or ''))


def gender_gap(word, s, verbs=frozenset()):
    """Номер токена-пропуска во фразе s для рода слова word или None."""
    tok = s['tok']
    if len(word['gender']) != 1 or len(tok) < 3:
        return None
    art, noun = tok[0], tok[1]
    if art[0] != ART[word['gender'][0]] or noun[4] != word['id'] or noun[0] != word['lemma'] or 'Number=Plur' in noun[3]:
        return None
    lemma = word['lemma'].lower()
    for text, _, upos, morph, ref in tok[2:]:
        low = text.lower()
        if low in GIVES or ref == word['id'] or text == word['lemma'] or (upos == 'PRON' and (low in RELATIVE or 'Gender=' in morph)):
            return None
        # слово с той же основой выдаёт род: «das Unglück», «der Marktplatz», «die Sprechstunde»
        if upos == 'NOUN' and low.endswith(lemma):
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
            before[2] == 'DET' and 'Number=Plur' in before[3] and _same_case(before[3], morph)))):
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


def pres_gap(p):
    def gap(word, s, verbs=frozenset()):
        """Номер токена-пропуска во фразе s для формы Präsens лица p глагола word или None."""
        tok = s['tok']
        if word.get('sep') or len(tok) < 3 or helper(word, tok):
            return None
        i = _once(word, tok)
        if i is None:
            return None
        text, _, upos, morph, _ = tok[i]
        if upos not in ('VERB', 'AUX') or _feat(morph, 'Mood') != 'Ind' or _feat(morph, 'Tense') != 'Pres' \
                or _feat(morph, 'VerbForm') != 'Fin' or (_feat(morph, 'Person'), _feat(morph, 'Number')) != (p[0], 'Sing' if p[1] == 's' else 'Plur'):
            return None
        forms = {x.split(' ')[0] for xs in word['pres'] for x in xs}
        if (text if i else text[0].lower() + text[1:]) not in word['pres'][PERSONS.index(p)]:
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


# поле → (часть речи, как найти пропуск)
GAPS = {'gender': ('noun', gender_gap), 'plural': ('noun', plural_gap), **{f'pres:{p}': ('verb', pres_gap(p)) for p in PERSONS}}


RARE = 60000


def limits(words):
    """Уровень → порог простоты: частотность, чаще которой три четверти слов этого уровня (A1 ≈ 8000)."""
    by = {}
    for w in words:
        if w.get('freq') and w.get('level'):
            by.setdefault(w['level'], []).append(w['freq'])
    return {lv: sorted(xs)[3 * len(xs) // 4] for lv, xs in by.items()}


def rank(s, freq=None, word=None, limit=None):
    """Чем меньше, тем лучше: есть русский; простота по уровню слова — самое редкое другое существительное или глагол
    в пределах limit, до двух limit, дальше (мягко: на ступень, а не запрет); перевод человека; проще; Tatoeba; короче.
    freq — id слова → freq; limit — порог уровня спрашиваемого слова (limits), без него — ступени нет."""
    ru = s.get('ru')
    freq = freq or {}
    hard = max((freq.get(t[4]) or RARE for t in s['tok'] if t[2] in ('NOUN', 'VERB') and t[4] != word), default=0)
    over = 0 if limit is None or hard <= limit else 1 if hard <= 2 * limit else 2
    return (not ru, over, not (ru and str(s.get('ru_by', '')).startswith('tatoeba:')), hard,
            not str(s.get('id', '')).startswith('t:'), len(s['tok']))
