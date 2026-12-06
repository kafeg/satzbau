"""Пример к слову в разборе ответа (docs/app.md, «Экран ответа»): фраза, где слово стоит в нужной форме.

Выбирается при сборке, как фраза для пропуска (tools/lib/clozes.py): таблица EXAMPLES — «поле → часть речи, как найти
токен слова и что предпочесть». Поля: sg и pl — существительное в ед. и мн. ч. (разбор рода и множественного),
pres:2s — глагол в Präsens этим лицом (past:2s — в Präteritum), imp:du — Imperativ к этому лицу (тот же отбор, что у фразы для пропуска,
clozes.imp_gap; у отделяемого выделена и приставка), perf — Perfekt (clozes.perfekt: выделены Partizip II и aux),
adj, conjunction, question, formula — слово без форм (прилагательное в любой форме, союз, вопросительное слово, оборот —
словами подряд): поле — его часть речи (пример в «Словах»).

- Существительное: токен этой записи с Number=Sing или Plur. С заглавной в начале фразы или после знака — только если
  это не форма глагола: «Bitte beruhige dich.», «Rauchen ist ungesund.», «Grüße deine Eltern.» — глагол, а не Bitte,
  Rauch, Grüße (тот же фильтр, что у фразы для пропуска). В ед. ч. (пример к роду) первыми — фразы, где прямо перед
  словом артикль этого рода, который род выдаёт однозначно: der у m, das у n, die, eine, keine у f; потом ein, kein у m
  и n (der и das они не различают: «Ein Jahr Garantie»). «Ich will Geld», «der Frau» (дательный) род не показывают.
- Глагол: токен этой записи в Präsens с этим лицом, не Imperativ (без «!» и не глаголом первым в утверждении: «Steht
  auf, Brüder!»); у отделяемого — с приставкой после глагола отдельным токеном; у модального (clozes.modal) выделен и
  инфинитив в конце, если он есть. Форма — из записи этого лица: разметка ошибается в лице («Möchtest du» как ihr). У haben, sein, werden — только в своём
  значении: во фразе нет Partizip II и Infinitiv другого глагола («Ich habe zugenommen», «Du wirst duschen» —
  вспомогательные; clozes.helper).

Порядок: есть русский перевод (английский — только когда русского нет ни у одной фразы), перевод фразы называет перевод
слова (srcs.translates), предпочтение поля (артикль рода), перевод человека, короче, раньше в базе.
"""
import clozes
import srcs

# артикль рода прямо перед словом: однозначный (der у m, das у n, die, eine, keine у f) и ein, kein — у m и n одинаковый
GENDER_ART = {'m': {'der'}, 'f': {'die', 'eine', 'keine'}, 'n': {'das'}}
EIN = {'ein', 'kein'}


def shows_gender(word, tok, i):
    """Насколько артикль перед словом выдаёт род: 0 — однозначно (der Tisch, eine Lampe, das Haus), 1 — ein, kein у m и n
    (род виден, но der и das не различает: «Ein Jahr Garantie»), 2 — артикля рода нет."""
    if i == 0 or len(word['gender']) != 1:
        return 2
    a, g = tok[i - 1][0].lower(), word['gender'][0]
    return 0 if a in GENDER_ART[g] else 1 if g != 'f' and a in EIN else 2


def noun(number):
    def find(word, s, verbs):
        """(номер токена, номер приставки, предпочтение: меньше — лучше) или None."""
        tok = s['tok']
        for i, (text, _, _, morph, ref) in enumerate(tok):
            if ref != word['id'] or f'Number={number}' not in morph:
                continue
            if (i == 0 or tok[i - 1][2] == 'PUNCT') and text.lower() in verbs:
                return None
            return i, None, shows_gender(word, tok, i) if number == 'Sing' else 0
        return None
    return find


def finite(field, p):
    """Пример формы лица p в Präsens (field pres) или Präteritum (past; только у глаголов, у которых его спрашиваем)."""
    def find(word, s, verbs):
        tok = s['tok']
        if s['de'].endswith('!') or clozes.helper(word, tok) or field == 'past' and word['lemma'] not in clozes.SPOKEN:
            return None
        part = particle(word)
        for i, (text, _, _, morph, ref) in enumerate(tok):
            # форма — из записи этого лица, разметка согласна или форма однозначна (clozes.finite)
            if ref != word['id'] or not clozes.finite(word, field, p, text if i else text[0].lower() + text[1:], morph):
                continue
            if i == 0 and not s['de'].endswith('?'):
                return None
            also = next((k for k in range(len(tok) - 1, i, -1) if tok[k][0] == part), None) if part else None
            if part and also is None:
                return None
            if part is None and clozes.modal(word):
                # у модального — инфинитив в конце, если он есть, как во фразе для пропуска
                also = clozes.second(word, tok, i)
            return i, also, 0
        return None
    return find


def particle(word):
    """Отделяемая приставка глагола (stehe auf → auf), иначе None."""
    third = (word.get('pres') or [[], [], []])[2]
    part = third[0].split(' ', 1)[1] if word.get('sep') and third and ' ' in third[0] else None
    # из двух слов (kennen lernen) — без требования приставки, как раньше у примера
    return part if part and ' ' not in part else None


def imp(p):
    gap = clozes.imp_gap(p)
    def find(word, s, verbs):
        i = gap(word, s, verbs)
        return None if i is None else (i, clozes.second(word, s['tok'], i), 0)
    return find


def perf(word, s, verbs):
    """aux и Partizip II Perfekt (clozes.perfekt) по порядку во фразе: второй выделяется после первого; первыми — с
    основным aux и основным Partizip II."""
    hit = clozes.perfekt(word, s['tok'])
    if hit is None:
        return None
    j, i = hit
    return min(i, j), max(i, j), (s['tok'][j][1] != word['aux'][0]) + (s['tok'][i][0] != clozes.participles(word)[0])


def token(word, s, verbs):
    """Токен этой записи в любой форме: у прилагательного — при существительном или сказуемым."""
    return next(((i, None, 0) for i, t in enumerate(s['tok']) if t[4] == word['id']), None)


def in_row(word, s, verbs):
    """Оборот — его слова подряд, без регистра (Guten Tag): выделены первое и последнее. Из одного слова — не глагол и не
    существительное: «Ich danke dir» — danken, «Die Bitte» — Bitte."""
    tok, ws = s['tok'], word['lemma'].lower().split()
    for i in range(len(tok) - len(ws) + 1):
        if [t[0].lower() for t in tok[i:i + len(ws)]] == ws and (len(ws) > 1 or tok[i][2] not in ('VERB', 'NOUN')):
            return i, i + len(ws) - 1 if len(ws) > 1 else None, 0
    return None


# поле → (часть речи, как найти)
EXAMPLES = {**{p: (p, token) for p in ('adj', 'conjunction', 'question')}, 'formula': ('formula', in_row), 'sg': ('noun', noun('Sing')), 'pl': ('noun', noun('Plur')), **{f'{f}:{p}': ('verb', finite(f, p)) for f in clozes.TENSE for p in clozes.PERSONS},
            **{f'imp:{p}': ('verb', imp(p)) for p in clozes.IMP}, 'perf': ('verb', perf)}


def rank(s, pref, word):
    """Чем меньше, тем лучше: есть русский перевод, перевод фразы (русский или английский: «даёт» не похоже на «давать»,
    «gives» на «give» — да) называет перевод слова — пример показывает значение карточки, не «Gibt es uns? — Мы
    существуем?» к geben «давать»; предпочтение поля, перевод человека, короче."""
    shows = any(srcs.translates(word.get(x), s.get(x), x, phrases=True) for x in ('ru', 'en'))
    return (not s.get('ru'), not shows, pref,
            not str(s.get('ru_by', '')).startswith('tatoeba:'), len(s['tok']))
