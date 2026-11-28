#!/usr/bin/env python3
"""Импорт глаголов: words/verbs/*.yaml и evidence/verbs.jsonl из data/raw.

Импорт разовый: дальше правда — words/, их правят руками. Повторный прогон перезаписывает
words/verbs и стирает решения `decided`, поэтому после ручных правок его не запускают.

Список лемм — глаголы ручного отбора v1 (`git show v1:content/build/verbs.json`) и tools/verbs_seed.yaml
(базовые и частые по Tatoeba, docs/data-model.md, «Глагол»). Порядок форм учитывает фразы
sentences/tatoeba, если они уже размечены под глаголы: после import_sentences.py импорт прогоняют ещё раз.
"""
import collections, os, sys

import yaml

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import srcs, wordfiles  # noqa: E402
from checks import verbs  # noqa: E402
from srcs import IMP, PERSONS  # noqa: E402
from wordfiles import ranked  # noqa: E402

ROOT = srcs.ROOT
SLOTS = PERSONS + ('past', 'pp', 'aux') + IMP


def seed():
    """лемма → {lv, ru}: отбор v1, потом tools/verbs_seed.yaml (уровень и перевод — решения, docs/data-model.md,
    «Глагол»): перевод там — подсказка, какое значение учить; в запись он идёт, только если его знают словари."""
    out = {w: {'lv': v['lv'], 'ru': v.get('ru')} for w, v in wordfiles.v1('content/build/verbs.json').items()}
    extra = yaml.safe_load(open(os.path.join(ROOT, 'tools', 'verbs_seed.yaml'), encoding='utf-8'))
    for lv, ws in extra.items():
        for w, ru in ws.items():
            out.setdefault(w, {'lv': lv, 'ru': ru})
    return out


def flat(v):
    out = {p: v['pres'][p] for p in PERSONS}
    out.update({k: v['imp'][k] for k in IMP}, past=v['past'], pp=v['pp'], aux=v['aux'])
    return out


def is_form_of(r):
    ss = r.get('senses') or []
    return 'form-of' in (r.get('tags') or []) or bool(ss) and all('form-of' in (s.get('tags') or []) for s in ss)


def translations(r):
    tr = collections.defaultdict(lambda: collections.defaultdict(list))
    for t in r.get('translations', []):
        if t.get('lang_code') in ('ru', 'en') and t.get('word'):
            lst = tr[t['lang_code']][t.get('sense_index') or '?']
            for x in srcs.ru_items(t['word']) if t['lang_code'] == 'ru' else [t['word'].strip()]:
                if x not in lst:
                    lst.append(x)
    return {k: dict(tr[k]) for k in ('ru', 'en')}


def glosses(r, n=3):
    return [g for s in (r.get('senses') or [])[:n] for g in (s.get('glosses') or [])[:1] if 'form-of' not in (s.get('tags') or [])]


def pass_wikt(path, lemmas, kind):
    out = collections.defaultdict(list)
    for r in srcs.jsonl(srcs.raw(path)):
        if r.get('pos') != 'verb' or r['word'] not in lemmas or is_form_of(r):
            continue
        v = srcs.ruwikt_verb(r) if kind == 'ruwikt' else srcs.verb_forms(r, kind)
        e = flat(v)
        if kind == 'dewikt':
            e.update(translations(r), de_gloss=glosses(r), refl=v['refl'])
        elif kind == 'enwikt':
            e['en'] = glosses(r)
        else:
            # у ruwikt значения не совпадают с dewikt по номерам: берём все
            e['ru'] = [x for g in glosses(r, None) for x in srcs.ru_items(g)]
        if any(e.get(k) for k in SLOTS) or e.get('ru') or e.get('en'):
            out[r['word']].append(e)
    return out


def pick_ru(e, v1ru, other, fd, own):
    """Перевод v1, если словари его знают; слово v1 с уточнением («снимать деньги») — если словари знают
    первое слово: уточнение уходит в скобки. Иначе — перевод dewikt по первому значению записи."""
    first = e['ru'].get('1') or next(iter(e['ru'].values()), [])
    if own:
        return ', '.join(ranked(first, [])[:2]) or None
    pool = [x for v in e['ru'].values() for x in v] + other + fd
    known = {srcs.norm(x) for x in pool}
    out = []
    for x in srcs.ru_items(v1ru or ''):
        if srcs.norm(x) in known:
            out.append(x)
        elif ' ' in x and srcs.norm(x.split()[0]) in known:
            out.append(f'{x.split()[0]} ({x.split(" ", 1)[1]})')
    if out:
        return ', '.join(out)
    xs = ranked(first, other) or ranked(other, []) or ranked(fd, [])
    return ', '.join(xs[:2]) or None


def pick_en(e, glosses_en, own, ru=None):
    """Английский перевод того значения dewikt, чей русский перевод выбран (abheben «снимать (деньги)» — не cut)."""
    mine = {srcs.norm(x) for x in srcs.ru_items(ru or '')}
    k = next((k for k, xs in e['ru'].items() if mine & {srcs.norm(x) for x in xs} and e['en'].get(k)), None)
    first = e['en'].get(k) if k else e['en'].get('1') or next(iter(e['en'].values()), [])
    if own:
        return ', '.join(ranked(first, [])[:2]) or None
    xs = ranked(first, glosses_en) or ranked(glosses_en[:1], [])
    return ', '.join(xs[:2]) or None


def taught(es, v1ru):
    """Какую запись имел в виду отбор v1: по совпадению его перевода с переводами записи; иначе первая."""
    mine = {srcs.norm(x.split()[0]) for x in srcs.ru_items(v1ru or '')}
    return max(range(len(es)), key=lambda i: (len(mine & {srcs.norm(x) for v in es[i]['ru'].values() for x in v}), -i))


def record(i, e, lemma, n, info, is_taught, line, rank, seen):
    rid = f'v:{lemma}' + (f':{i + 1}' if i else '')
    own = n > 1 and not is_taught
    other_ru = [x for o in line['ruwikt'] for x in o['ru']]
    ru = pick_ru(e, info['ru'] if is_taught else None, other_ru, line['freedict'], own)
    en_gl = [g for x in line['enwikt'] for g in x['en']]
    rec = {'id': rid, 'lemma': lemma}
    if n > 1 and ru:
        rec['sense'] = srcs.ru_items(ru)[0]
    w = {'id': rid}
    def get(k):
        # пусто у dewikt (таблица возвратного съехала) — берём значения enwikt
        xs = e[k] or [x for o in line['enwikt'] for x in o.get(k, [])]
        return verbs.order(w, line, k, list(dict.fromkeys(xs)), seen.get(rid, {}))
    rec['pres'] = [get(p) for p in PERSONS]
    rec['past'], rec['pp'], rec['aux'] = get('past'), get('pp'), get('aux')
    rec['sep'] = bool(rec['pres'][2]) and ' ' in rec['pres'][2][0]
    rec['imp'] = [get('du'), get('ihr'), [x for x in e['Sie'] if x in {verbs.sie(y) for y in rec['pres'][5]}]]
    rec['ru'] = ru
    rec['en'] = pick_en(e, en_gl, own, ru)
    rec['freq'] = srcs.bucket(rank)
    rec['level'] = info['lv'] if is_taught else None
    rec['decided'] = {}
    rec['skip'] = {}
    return rec


def build():
    """Записи слов и строки выписки по data/raw, ничего не пишет."""
    S = seed()
    lemmas = set(S)
    print(f'лемм: {len(lemmas)}', flush=True)
    dew = pass_wikt('dewikt.jsonl.gz', lemmas, 'dewikt')
    print(f'dewikt: записей {sum(map(len, dew.values()))} у {len(dew)} лемм', flush=True)
    enw = pass_wikt('kaikki-de.jsonl', lemmas, 'enwikt')
    ruw = pass_wikt('kaikki-ru-de.jsonl', lemmas, 'ruwikt')
    print(f'enwikt: {len(enw)} лемм; ruwikt: {len(ruw)}', flush=True)
    lt = srcs.ltdict_verbs()
    fd = srcs.freedict()
    ranks = wordfiles.ranks()
    seen = verbs.phrase_forms()
    records, lines, missing = [], [], []
    for lemma in sorted(lemmas, key=str.lower):
        es = dew.get(lemma, [])
        if not es:
            missing.append(lemma)
            continue
        l = lt.get(lemma)
        line = {'lemma': lemma, 'dewikt': es, 'enwikt': enw.get(lemma, []), 'ruwikt': ruw.get(lemma, []),
                'ltdict': [dict(flat(l), sep=l['sep'], weak=l['weak'], mod=l['mod'])] if l else [],
                'freedict': fd.get(lemma, []) or fd.get('sich ' + lemma, []), 'rank': ranks.get(lemma.lower())}
        t = taught(es, S[lemma]['ru'])
        for i, e in enumerate(es):
            records.append(record(i, e, lemma, len(es), S[lemma], i == t, line, line['rank'], seen))
        lines.append(line)
    return records, lines, missing


def main():
    records, lines, missing = build()
    wordfiles.dump_evidence(lines, 'verbs')
    wordfiles.dump_words(records, 'verbs')
    print(f'записей: {len(records)}; лемм без dewikt: {len(missing)} {missing}')


if __name__ == '__main__':
    main()
