"""Фразы: перевод и его происхождение, ссылки токенов на записи слов."""
import glob, json, os, re

from srcs import ROOT

BY = re.compile(r'tatoeba:\d+|llm:[\w.-]+:\d{4}-\d{2}-\d{2}')


# откуда немецкий текст фразы: по папке и префиксу id; у Викисловаря и LLM — ещё и de_by
SENTENCE_DIRS = {'tatoeba': ('t:', None), 'wikt': ('w:', re.compile('dewikt')), 'gen': ('g:', BY)}


def check_sentences(ids, errors):
    """Фраза: есть перевод, у каждого перевода — откуда он; токены ссылаются на существующие записи.
    У примеров Викисловаря и LLM слово, ради которого фраза взята, должно быть привязано."""
    n, seen = 0, set()
    for d, (prefix, de_by) in SENTENCE_DIRS.items():
        for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', d, '*.jsonl'))):
            for line in open(p, encoding='utf-8'):
                s, n = json.loads(line), n + 1
                check_sentence(s, ids, prefix, de_by, seen, errors)
    return n


def check_sentence(s, ids, prefix, de_by, seen, errors):
    sid = s.get('id', '')
    if not sid.startswith(prefix) or sid in seen:
        errors['sentence-id'].append(f'{sid}: id не «{prefix}…» или повторяется')
    seen.add(sid)
    if de_by and not de_by.fullmatch(s.get('de_by', '')):
        errors['sentence'].append(f'{sid}: de_by «{s.get("de_by")}»')
    if prefix != 't:':
        word = sid[2:].rsplit(':', 1)[0]
        if word not in {t[4] for t in s.get('tok', [])}:
            errors['sentence-ref'].append(f'{sid}: слово {word} не привязано')
    if not s.get('de') or not (s.get('ru') or s.get('en')):
        errors['sentence'].append(f'{sid}: нет текста или перевода')
    for lang in ('ru', 'en'):
        if lang in s and not BY.fullmatch(s.get(f'{lang}_by', '')):
            errors['sentence'].append(f'{sid}: {lang}_by «{s.get(f"{lang}_by")}»')
    for t in s.get('tok', []):
        if t[4] not in (None, '?') and t[4] not in ids:
            errors['sentence-ref'].append(f'{sid}: {t[0]} → {t[4]}')
        if t[2] == 'PUNCT' and t[4] is not None:
            errors['sentence-ref'].append(f'{sid}: знак «{t[0]}» привязан к {t[4]}')


GENDER = {'Masc': 'm', 'Fem': 'f', 'Neut': 'n'}
# род артикля в ед. ч. совпадает с родом существительного по words/ не реже этого: ниже — сломалась привязка
MIN_AGREE = 0.99


def check_gender_links(nouns, errors):
    """Привязка существительного к записи — по роду (research: замер падежа, проверка 3): токен, найденный только по
    форме (Herde — форма Herd), в ед. ч. — того же рода, что запись; род артикля перед словом совпадает с родом записи
    не реже MIN_AGREE (остальное — ошибки рода у spaCy и во фразах). Возвращает долю совпадений."""
    by = {w['id']: w for w in nouns}
    agree, n = 0, 0
    for d in SENTENCE_DIRS:
        for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', d, '*.jsonl'))):
            for line in open(p, encoding='utf-8'):
                s = json.loads(line)
                tok = s.get('tok', [])
                for i, t in enumerate(tok):
                    w, m = by.get(t[4]), feats(t[3])
                    if t[2] == 'NOUN' and w and m.get('Number') == 'Sing' and m.get('Gender') in GENDER \
                            and w['lemma'] not in (t[0], t[1]) and GENDER[m['Gender']] not in (w.get('gender') or []):
                        errors['sentence-gender'].append(f'{s["id"]}: {t[0]} ({m["Gender"]}) → {t[4]} {w.get("gender")}')
                    if t[2] == 'DET' and m.get('Number') == 'Sing' and m.get('Gender') in GENDER:
                        j = next((j for j in range(i + 1, len(tok)) if tok[j][2] not in ('ADJ', 'ADV', 'NUM')), None)
                        x = by.get(tok[j][4]) if j is not None and tok[j][2] == 'NOUN' else None
                        if x and x.get('number') != 'pl' and x.get('gender') and feats(tok[j][3]).get('Number') == 'Sing':
                            n += 1
                            agree += GENDER[m['Gender']] in x['gender']
    if n and agree / n < MIN_AGREE:
        errors['sentence-gender'].append(f'род артикля совпадает с родом слова в {agree} из {n} — меньше {MIN_AGREE:.0%}')
    return agree / n if n else 1.0


def feats(s):
    return dict(x.split('=', 1) for x in s.split('|') if '=' in x)
