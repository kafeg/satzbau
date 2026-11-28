"""Существительные: что объявляет часть речи общей проверке (checks/words.py, check_word).

Голоса полей gender, plural, gen_sg — таблица VOICES; здесь только своё: род из m/f/n, «только ед. ч.»
и «только мн. ч.», порядок форм множественного, основное слово сложного.
"""
import collections, glob, json, os

from srcs import ROOT
from checks import words

KEY = 'n'
KEYS = ['id', 'lemma', 'gender', 'plural', 'gen_sg', 'ru', 'en', 'freq', 'level', 'decided', 'skip']
OPT = {'sense', 'number', 'compound'}
FORM_SOURCES = words.WIKT
# поле → источники, чьи голоса его подтверждают (docs/data-model.md, «Подтверждение»)
VOICES = {f: FORM_SOURCES for f in ('gender', 'plural', 'gen_sg')}


own_dewikt = words.own_dewikt


def phrase_plurals():
    """id записи → {форма: сколько раз} во фразах Tatoeba: токен этой записи с Number=Plur."""
    out = collections.defaultdict(collections.Counter)
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            for t in json.loads(line)['tok']:
                if t[4] and t[4].startswith('n:') and 'Number=Plur' in t[3]:
                    out[t[4]][t[0]] += 1
    return out


def seen(ws):
    return phrase_plurals()


def shape(w, err):
    if not set(w['gender']) <= {'m', 'f', 'n'} or (not w['gender'] and w.get('number') != 'pl'):
        err('schema', w, f'род {w["gender"]}')
    return True


def values(w):
    # только мн. ч. (Shorts, Eltern): множественное и родительный не проверяются
    return {'gender': w['gender']} if w.get('number') == 'pl' else {k: w[k] for k in ('gender', 'plural', 'gen_sg')}


def empty(w, ev, field, err, warn):
    if field == 'gender':
        return
    de = own_dewikt(w, ev)
    # таблица склонения dewikt без множественного — «только ед. ч.»: dewikt сильнее формальных форм других
    if field == 'plural' and de and de['gen_sg'] and not de['plural']:
        if words.speaks(ev, field, FORM_SOURCES):
            warn('plural-sg-only', w, 'dewikt: только ед. ч., другие источники дают форму')
        return
    if words.speaks(ev, field, FORM_SOURCES) > (1 if any(e.get(field) for e in ev.get('dewikt', [])) else 0):
        err(f'{field}-empty', w, 'пусто, а другие источники форму дают')


def order(w, ev, field, xs, seen):
    if field != 'plural':
        return None
    de = own_dewikt(w, ev)
    others = [[e['plural'] for e in ev.get(src, [])] for src in ('enwikt', 'ruwikt')]
    # у трёх Викисловарей первой стоит основная: решает, кто ставит её первой, голоса не нужны
    return words.main_first(xs, de['plural'] if de else [], others, seen.get(w['id'], {}))


def own(w, ev, err, warn):
    if w.get('compound') != ev.get('head') or (ev.get('head') and not w['lemma'].lower().endswith(ev['head'].lower())):
        err('compound', w, f'основное слово {w.get("compound")} ≠ выписке {ev.get("head")}')
