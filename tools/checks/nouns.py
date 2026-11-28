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
FORM_SOURCES = words.VOICES[KEY]['plural']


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
    return main_first(xs, de['plural'] if de else [], others, seen.get(w['id'], {}))


def own(w, ev, err, warn):
    if w.get('compound') != ev.get('head') or (ev.get('head') and not w['lemma'].lower().endswith(ev['head'].lower())):
        err('compound', w, f'основное слово {w.get("compound")} ≠ выписке {ev.get("head")}')
