"""Общее для проверки слов любой части речи: файлы, выписки, голоса источников, формат решений, переводы."""
import glob, json, os

import yaml

import srcs
from srcs import ROOT

LEVELS = {'A1', 'A2', 'B1', None}


def load_words(pos):
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'words', pos, '*.yaml'))):
        out += yaml.safe_load(open(p, encoding='utf-8')) or []
    return out


def load_evidence(name):
    path = os.path.join(ROOT, 'evidence', f'{name}.jsonl')
    if not os.path.exists(path):
        return {}
    return {e['lemma']: e for e in map(json.loads, open(path, encoding='utf-8'))}


def votes(ev, field, value, sources):
    return sum(any(value in e.get(field, []) for e in ev.get(src, [])) for src in sources)


def speaks(ev, field, sources):
    """Сколько источников вообще что-то говорят об этом поле у леммы."""
    return sum(any(e.get(field) for e in ev.get(src, [])) for src in sources)


def proof(ev, field, value, w, err, warn, first, sources, name=None):
    """Первое значение — минимум два голоса, остальные — один; один голос при молчании остальных — предупреждение."""
    name = name or field
    v = votes(ev, field, value, sources)
    if v >= (2 if first else 1):
        return
    if v == 1 and speaks(ev, field, sources) == 1:
        warn(f'{name}-single', w, f'{value}: только один источник, остальные о слове молчат')
    else:
        err(f'{name}-disagree' if v else f'{name}-none', w,
            f'{value}: подтверждён {v} из {speaks(ev, field, sources)} источников, которые знают слово')


def check_head(w, keys, opt, pos, err):
    """Поля, id, уровень, причины решений. Ложь — запись дальше не проверять."""
    if missing := [k for k in keys if k not in w]:
        err('schema', w, f'нет полей {missing}')
        return False
    if extra := set(w) - set(keys) - opt:
        err('schema', w, f'лишние поля {sorted(extra)}')
    if not w['id'].startswith(f'{pos}:') or w['id'].split(':')[1] != w['lemma'] or not \
            (len(w['id'].split(':')) == 2 or w['id'].split(':')[2].isdigit()):
        err('schema', w, f'id не по формату {pos}:<лемма>[:n]')
    if w['level'] not in LEVELS:
        err('schema', w, f'уровень {w["level"]}')
    for k in ('decided', 'skip'):
        if not isinstance(w[k], dict) or any(not isinstance(v, str) or not v.strip() for v in w[k].values()):
            err('schema', w, f'{k}: у каждой записи нужна причина')
    return True


def pool(ev, lang):
    """Все переводы леммы на lang по выписке: dewikt по записям, ruwikt и FreeDict (ru), глоссы enwikt (en)."""
    out = set()
    for e in ev.get('dewikt', []):
        out |= {srcs.norm(y) for v in e[lang].values() for x in v for y in srcs.ru_items(x)}
    if lang == 'ru':
        out |= {srcs.norm(x) for e in ev.get('ruwikt', []) for x in e.get('ru', [])}
        out |= {srcs.norm(x) for x in ev.get('freedict', [])}
    else:
        out |= {srcs.norm(x) for e in ev.get('enwikt', []) for g in e.get('en', []) for x in srcs.ru_items(g)}
    return out


def check_translations(w, ev, err):
    for lang in ('ru', 'en'):
        if lang in w['decided']:
            continue
        if not w[lang]:
            if w['level']:
                err(f'{lang}-none', w, 'нет перевода у слова с уровнем')
            continue
        known = pool(ev, lang)
        bad = [x for x in srcs.ru_items(w[lang]) if srcs.norm(x) not in known]
        if bad or not srcs.ru_items(w[lang]):
            err(f'{lang}-proof', w, f'нет в словарях: {bad or w[lang]}')


def check_freq(w, ev, err):
    if w['freq'] != srcs.bucket(ev.get('rank')):
        err('freq', w, f'{w["freq"]} ≠ {srcs.bucket(ev.get("rank"))} по рангу {ev.get("rank")}')
