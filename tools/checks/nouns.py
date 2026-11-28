"""Существительные: каждый факт подтверждён источниками по выпискам evidence/ или `decided`."""
import collections, glob, json, os

from srcs import ROOT
from checks import words

NOUN_KEYS = ['id', 'lemma', 'gender', 'plural', 'gen_sg', 'ru', 'en', 'freq', 'level', 'decided', 'skip']
NOUN_OPT = {'sense', 'number', 'compound'}
FORM_SOURCES = ('dewikt', 'enwikt', 'ruwikt')


def proof(ev, field, value, w, err, warn, first):
    words.proof(ev, field, value, w, err, warn, first, FORM_SOURCES)


def speaks(ev, field):
    return words.speaks(ev, field, FORM_SOURCES)


def own_dewikt(w, ev):
    """Запись dewikt, из которой взята эта запись слова: n:Bank — первая, n:Bank:2 — вторая."""
    parts = w['id'].split(':')
    i = int(parts[2]) - 1 if len(parts) > 2 else 0
    de = ev.get('dewikt', [])
    return de[i] if i < len(de) else None


def phrase_plurals():
    """id записи → {форма: сколько раз} во фразах Tatoeba: токен этой записи с Number=Plur."""
    out = collections.defaultdict(collections.Counter)
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            for t in json.loads(line)['tok']:
                if t[4] and t[4].startswith('n:') and 'Number=Plur' in t[3]:
                    out[t[4]][t[0]] += 1
    return out


def main_first(xs, de, others, seen):
    """Основная форма — первой: во фразах (от двух раз) чаще других; иначе её ставит первой больше
    источников (у каждого первой стоит основная); иначе — порядок dewikt.
    de — формы записи dewikt, others — списки форм по записям enwikt и ruwikt, seen — счёт во фразах."""
    def firsts(x):
        return (de[:1] == [x]) + sum(any(e[:1] == [x] for e in es) for es in others)
    return sorted(xs, key=lambda x: (-seen.get(x, 0) if seen.get(x, 0) >= 2 else 0, -firsts(x),
                                     de.index(x) if x in de else len(de)))


def check_plural_order(w, ev, seen, err):
    de = own_dewikt(w, ev)
    others = [[e['plural'] for e in ev.get(src, [])] for src in ('enwikt', 'ruwikt')]
    want = main_first(w['plural'], de['plural'] if de else [], others, seen.get(w['id'], {}))
    if want != w['plural']:
        err('plural-order', w, f'основная форма первой: {want} (docs/data-model.md, «Основная форма»)')


def check_forms(w, ev, field, err, warn):
    xs = w[field]
    if field in w['decided']:
        return
    de = own_dewikt(w, ev)
    # таблица склонения dewikt без множественного — «только ед. ч.»: dewikt сильнее формальных форм других
    if not xs and field == 'plural' and de and de['gen_sg'] and not de['plural']:
        if speaks(ev, field):
            warn('plural-sg-only', w, 'dewikt: только ед. ч., другие источники дают форму')
        return
    if not xs:
        if speaks(ev, field) > (1 if any(e.get(field) for e in ev.get('dewikt', [])) else 0):
            err(f'{field}-empty', w, 'пусто, а другие источники форму дают')
        return
    for i, x in enumerate(xs):
        proof(ev, field, x, w, err, warn, i == 0)


def check_noun(w, ev, err, warn, seen=None):
    if not words.check_head(w, NOUN_KEYS, NOUN_OPT, 'n', err):
        return
    if not set(w['gender']) <= {'m', 'f', 'n'} or (not w['gender'] and w.get('number') != 'pl'):
        err('schema', w, f'род {w["gender"]}')
    if ev is None:
        err('evidence', w, 'нет выписки из источников')
        return
    if w.get('compound') != ev.get('head') or (ev.get('head') and not w['lemma'].lower().endswith(ev['head'].lower())):
        err('compound', w, f'основное слово {w.get("compound")} ≠ выписке {ev.get("head")}')
    if 'gender' not in w['decided']:
        for i, g in enumerate(w['gender']):
            proof(ev, 'gender', g, w, err, warn, i == 0)
    if w.get('number') != 'pl':
        check_forms(w, ev, 'plural', err, warn)
        if seen is not None and len(w['plural']) > 1 and 'plural' not in w['decided']:
            check_plural_order(w, ev, seen, err)
    if w.get('number') != 'pl':
        check_forms(w, ev, 'gen_sg', err, warn)
    words.check_translations(w, ev, err)
    words.check_freq(w, ev, err)
