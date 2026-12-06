"""Präteritum: какие глаголы спрашиваем (docs/ex-pret.md, rules/past.yaml, past-spoken). В разговоре прошедшее — Perfekt,
а у этих глаголов — Präteritum. Глагол — в списке правила (два источника) и во фразах Tatoeba его прошедшее — Präteritum
хотя бы в трёх случаях из четырёх: изъявительное Präteritum против Partizip II рядом с haben или sein в Präsens.
"""
import collections, glob, json, os

import yaml

from srcs import ROOT

MIN_SHARE = 0.75
AUX = {'haben', 'sein'}


def rule():
    return next(r for r in yaml.safe_load(open(os.path.join(ROOT, 'rules', 'past.yaml'), encoding='utf-8')) if r['id'] == 'past-spoken')


def spoken():
    """Леммы, у которых спрашиваем Präteritum."""
    return set(rule()['verbs'])


SPOKEN = spoken()


def feats(s):
    return dict(x.split('=', 1) for x in s.split('|') if '=' in x)


def counts():
    """id глагола → (Präteritum, Perfekt) во фразах Tatoeba."""
    out = collections.defaultdict(lambda: [0, 0])
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            tok = json.loads(line)['tok']
            aux = any(t[1] in AUX and feats(t[3]).get('Tense') == 'Pres' and feats(t[3]).get('VerbForm') == 'Fin' for t in tok)
            for t in tok:
                f = feats(t[3])
                if not t[4] or t[2] not in ('VERB', 'AUX'):
                    continue
                if f.get('VerbForm') == 'Fin' and f.get('Mood') == 'Ind' and f.get('Tense') == 'Past':
                    out[t[4]][0] += 1
                elif f.get('VerbForm') == 'Part' and aux:
                    out[t[4]][1] += 1
    return out


def check(errors):
    """Два источника из rules/sources.yaml; у каждого глагола списка — запись курса, формы Präteritum по лицам и доля
    Präteritum во фразах не ниже MIN_SHARE. Возвращает число глаголов."""
    src = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    r = rule()
    refs = r.get('sources', [])
    if any(x['src'] not in src for x in refs) or len({x['src'] for x in refs}) < 2:
        errors['past'].append(f'{r["id"]}: нужны два разных источника из rules/sources.yaml')
    verbs = {}
    for p in glob.glob(os.path.join(ROOT, 'words', 'verbs', '*.yaml')):
        for w in yaml.safe_load(open(p, encoding='utf-8')) or []:
            if w.get('level'):
                verbs.setdefault(w['lemma'], w)
    n = counts()
    for lemma in r['verbs']:
        w = verbs.get(lemma)
        if not w or not all(w['past']):
            errors['past'].append(f'{lemma}: нет записи курса с формами Präteritum всех лиц')
            continue
        past, perf = n[w['id']]
        if past + perf == 0 or past / (past + perf) < MIN_SHARE:
            errors['past'].append(f'{lemma}: во фразах Präteritum {past}, Perfekt {perf} — меньше {MIN_SHARE:.0%}')
    return len(r['verbs'])
