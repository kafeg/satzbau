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
# клетки с пометами (words.marked): форма с пометой без decided в запись не идёт
MARKED = ('plural', 'gender')


own_dewikt = words.own_dewikt

# мн. ч. в речи почти нет (docs/ex-plural.md, «Какие слова»): ед. ч. в корпусе не реже RARE_SG, формы мн. ч. (с дательным)
# вместе — реже RARE_SHARE от него: Musik 59500 — Musiken 3, Polizei 40572 — Polizeien 0
RARE_SG, RARE_SHARE = 1000, 0.001


def rare_plural(w, ev):
    """Причина не спрашивать множественное записи w по счёту корпуса выписки (lexicon.corpus) или None. Не меряем, если
    форма мн. ч. совпадает с ед. ч. (Zimmer) или у какой-то формы нет счёта (омоним: Reise — и Reis, и Reise)."""
    use, lemma = (ev or {}).get('corpus', {}), w['lemma']
    pl = [x for x in w.get('plural', []) if x not in {lemma, *w.get('gen_sg', [])}]
    if not pl or lemma not in use or any(x not in use for x in pl):
        return None
    n = sum(use.get(x, 0) for x in {*pl, *(x + 'n' for x in pl)})
    if use[lemma] < RARE_SG or n >= use[lemma] * RARE_SHARE:
        return None
    return f'мн. ч. в речи почти нет: {n} на {use[lemma]} ед. ч. (FrequencyWords)'


def align(entry, cands):
    """Запись другого источника, которая описывает то же значение: род и множественное."""
    def score(c):
        return (len(set(c['gender']) & set(entry['gender'])) * 2
                + len(set(c['plural']) & set(entry['plural'])))
    best = max(cands, key=score, default=None)
    return best if best and (len(cands) == 1 or score(best) > 0) else None


def two_sources(e, ev):
    """Формы мн. ч., которые дают два источника из трёх: запись dewikt e и записи enwikt и ruwikt того же значения.
    У dewikt таблица без множественного — «только ед. ч.» (empty): формальные формы других не добавляются."""
    if not e['plural'] and e['gen_sg']:
        return []
    lists = [e['plural']] + [a['plural'] if (a := align(e, ev.get(s, []))) else [] for s in ('enwikt', 'ruwikt')]
    n = collections.Counter(x for xs in lists for x in set(xs))
    return [x for x in dict.fromkeys(x for xs in lists for x in xs) if n[x] >= 2]


def genders(e):
    """Рода записи dewikt без регионального (Butter: die, не der — srcs.dewikt_gender_marks)."""
    return [g for g in e['gender'] if g not in (e.get('gender_marks') or {})]


def plural_forms(e, ev):
    """Формы мн. ч. записи (docs/data-model.md, «Существительное»): формы dewikt и те, что дают два источника
    (Kaufleute у Kaufmann), без форм с пометой (Mannen, Wägen — words.marked)."""
    m = words.marked(ev, e, 'plural')
    return [x for x in dict.fromkeys(e['plural'] + two_sources(e, ev)) if x not in m]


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
    return words.main_first(xs, de['plural'] if de else [], others, seen.get(w['id'], {}), corpus=ev.get('corpus'),
                            other={w['lemma'], *w.get('gen_sg', [])})


def own(w, ev, err, warn):
    de = own_dewikt(w, ev)
    if de and w.get('number') != 'pl' and 'plural' not in w['decided']:
        m = words.marked(ev, de, 'plural')
        if miss := [x for x in two_sources(de, ev) if x not in w['plural'] and x not in m]:
            err('plural-missing', w, f'{miss}: форму дают два источника, в записи её нет')
    if w.get('compound') != ev.get('head') or (ev.get('head') and not w['lemma'].lower().endswith(ev['head'].lower())):
        err('compound', w, f'основное слово {w.get("compound")} ≠ выписке {ev.get("head")}')
