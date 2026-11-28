#!/usr/bin/env python3
"""Импорт существительных — общий конвейер tools/lexicon.py; здесь только то, что объявляет существительное.

  python3 -I tools/import_nouns.py      ⚠ перезаписывает words/nouns и стирает решения: сейчас не запускать

Список лемм — существительные ручного отбора v1 (`git show v1:content/build/nouns.json`). Этот прогон
строит общую таблицу «форма → леммы» и ранги (data/work): имена стран — существительные.
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon, srcs  # noqa: E402
from checks import nouns  # noqa: E402


def align(entry, cands):
    """Запись другого источника, которая описывает то же значение: род и множественное."""
    def score(c):
        return (len(set(c['gender']) & set(entry['gender'])) * 2
                + len(set(c['plural']) & set(entry['plural'])))
    best = max(cands, key=score, default=None)
    return best if best and (len(cands) == 1 or score(best) > 0) else None


def heads(lemmas):
    """Возможные основные слова сложных слов: все окончания лемм от трёх букв, с большой буквы."""
    return {t[0].upper() + t[1:] for w in lemmas for i in range(1, len(w) - 2) for t in [w[i:].lstrip('-')] if t}


class Noun(lexicon.Pos):
    key, name, wikt = 'n', 'nouns', 'noun'
    keep = ('gender', 'plural')
    dewikt_keys = ('gender', 'plural', 'gen_sg', 'number', 'ru', 'en', 'de_gloss')
    makes_forms = True

    def seed(self):
        return lexicon.v1('content/build/nouns.json')

    def wanted(self, lemmas):
        return lemmas | heads(lemmas)

    def entry(self, r, wanted):
        w, pos, tags = r['word'], r.get('pos'), r.get('tags') or []
        # Pkw, U-Bahnhof — сокращения с родом и формами; страны и моря — имена собственные с родом
        if pos == 'abbrev' and 'noun' in tags:
            pos = 'noun'
        return pos if pos in ('noun', 'name') and w in wanted and 'form-of' not in tags else None

    def other(self, r, wanted):
        return r.get('pos') == 'noun' and r['word'] in wanted and 'form-of' not in (r.get('tags') or [])

    def facts(self, r, kind):
        f = srcs.noun_forms(r)
        if kind == 'dewikt':
            f['pos'] = r.get('pos') if r.get('pos') != 'abbrev' else 'noun'
            f['number'] = 'pl' if not f['gender'] and f['plural'] and not any(
                'singular' in (x.get('tags') or []) for x in r.get('forms', [])) else 'sg'
        elif kind == 'enwikt':
            f['gender'] = srcs.enwikt_gender(r) or f['gender']
        return f, {}

    def prefer(self, es):
        return [e for e in es if e['pos'] == 'noun'] or es

    def fallback(self, lemma, info, dew, other):
        if other['enwikt'].get(lemma):
            # леммы нет в dewikt: запись по enwikt — один источник, verify покажет предупреждения
            x = other['enwikt'][lemma][0]
            return [dict(gender=x['gender'], plural=x['plural'], gen_sg=x['gen_sg'], number='sg',
                         ru={}, en={}, de_gloss=[], pos='noun')], {}, {}
        # сложного слова нет ни в одном словаре: род и формы — от основного слова, которое в dewikt есть
        # (der Knopf, die Knöpfe → der Halteknopf, die Halteknöpfe); выписка — его записи с приставкой
        for i in range(1, len(lemma) - 2):
            head = lemma[i].upper() + lemma[i + 1:]
            if head in dew:
                pre = lemma[:i]
                def fix(x):
                    return pre + (x if pre.endswith('-') else x[0].lower() + x[1:])
                def tr(e):
                    return dict(e, plural=[fix(x) for x in e['plural']], gen_sg=[fix(x) for x in e['gen_sg']],
                                ru={} if isinstance(e.get('ru'), dict) else [],
                                en={} if isinstance(e.get('en'), dict) else [], de_gloss=[])
                es = [e for e in dew[head] if info.get('g') in e['gender']] or dew[head][:1]
                return ([tr(es[0])], {k: [tr(e) for e in v.get(head, [])] for k, v in other.items()},
                        {'head': head, 'note': f'{lemma} ← {head}'})
        return None

    def match(self, e, cands):
        al = align(e, cands)
        return [al] if al else []

    def taught_score(self, e, info, ruwikt):
        # перевод отбора против переводов самой записи, потом род отбора (die Kiwi, das Trikot),
        # выровненная запись ruwikt — последней
        mine = {srcs.norm(x) for x in srcs.ru_items(info.get('ru') or '')}
        al = align(e, ruwikt)
        return (len(mine & {srcs.norm(x) for v in e['ru'].values() for x in v}), info.get('g') in e['gender'],
                len(mine & {srcs.norm(x) for x in (al['ru'] if al else [])}))

    def head(self, line):
        return {'compound': line['head']} if line.get('head') else {}

    def fields(self, rid, e, lemma, line, ctx):
        other = ctx['other']
        out = {'gender': lexicon.ordered('gender', e, lemma, other),
               # основная форма первой — правило проверки; фраз при импорте ещё нет
               'plural': nouns.main_first(e['plural'], e['plural'],
                                          [[x['plural'] for x in other[s].get(lemma, [])] for s in other], {}),
               'gen_sg': lexicon.ordered('gen_sg', e, lemma, other)}
        if e['number'] == 'pl':
            out['number'] = 'pl'
        return out


NOUN = Noun()


def build():
    return lexicon.build(NOUN)


if __name__ == '__main__':
    lexicon.main(NOUN)
