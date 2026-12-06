#!/usr/bin/env python3
"""Импорт существительных — общий конвейер tools/lexicon.py; здесь только то, что объявляет существительное.

  python3 -I tools/import_nouns.py      выписки — заново, в words/nouns — только новые записи (lexicon.merge)

Список лемм — существительные ручного отбора v1 (`git show v1:content/build/nouns.json`) и `tools/nouns_seed.yaml`.
"""
import os, sys
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon, srcs  # noqa: E402
from checks import nouns, words  # noqa: E402


def heads(lemmas):
    """Возможные основные слова сложных слов: все окончания лемм от трёх букв, с большой буквы."""
    return {t[0].upper() + t[1:] for w in lemmas for i in range(1, len(w) - 2) for t in [w[i:].lstrip('-')] if t}


class Noun(lexicon.Pos):
    key, name, wikt = 'n', 'nouns', 'noun'
    upos = ('NOUN', 'PROPN')
    check = nouns
    columns = {'compound': 'text', 'gender': 'json', 'plural': 'json', 'gen_sg': 'json', 'number': 'text'}
    defaults = {'number': 'sg'}
    keep = ('gender', 'plural')
    counted = ('plural',)
    dewikt_keys = ('gender', 'plural', 'gen_sg', 'number', 'ru', 'en', 'de_gloss', 'marks', 'gender_marks')

    def seed(self):
        """Отбор v1, потом tools/nouns_seed.yaml: уровень и подсказка значения — решения (docs/data-model.md)."""
        out = lexicon.v1('content/build/nouns.json')
        for lv, ws in lexicon.seed_yaml('nouns_seed.yaml').items():
            for w, ru in ws.items():
                out.setdefault(w, {'w': w, 'lv': lv})['ru'] = ru
        return out

    def wanted(self, lemmas):
        return lemmas | heads(lemmas)

    def form_names(self, lemmas):
        # страны и моря у dewikt — имена собственные с родом: их формы — в общей таблице
        return self.wanted(lemmas)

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
            if m := srcs.dewikt_gender_marks(r, f['gender']):
                return f, {'gender_marks': m}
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
                def fix(x, pre=pre):  # приставка этого шага цикла
                    return pre + (x if pre.endswith('-') else x[0].lower() + x[1:])
                def tr(e):
                    return dict(e, plural=[fix(x) for x in e['plural']], gen_sg=[fix(x) for x in e['gen_sg']],
                                ru={} if isinstance(e.get('ru'), dict) else [],
                                en={} if isinstance(e.get('en'), dict) else [], de_gloss=[])
                es = [e for e in dew[head] if info.get('g') in e['gender']] or dew[head][:1]
                return ([tr(es[0])], {k: [tr(e) for e in v.get(head, [])] for k, v in other.items()},
                        {'head': head, 'note': f'{lemma} ← {head}'})
        return None

    def match(self, e, cands, line=None):
        al = nouns.align(e, cands)
        return [al] if al else []

    def taught_score(self, e, info, ruwikt):
        # перевод отбора против переводов самой записи, потом род отбора (die Kiwi, das Trikot),
        # выровненная запись ruwikt — последней
        mine = {srcs.norm(x) for x in srcs.ru_items(info.get('ru') or '')}
        al = nouns.align(e, ruwikt)
        return (len(mine & {srcs.norm(x) for v in e['ru'].values() for x in v}), info.get('g') in e['gender'],
                len(mine & {srcs.norm(x) for x in (al['ru'] if al else [])}))

    def head(self, line):
        return {'compound': line['head']} if line.get('head') else {}

    def marks(self, r, e):
        return srcs.dewikt_marks(r, e['plural'], True)

    def fields(self, rid, e, lemma, line, ctx):
        v = nouns.VOICES
        # голоса самой леммы: у сложного слова по основному (Busführerschein ← Führerschein) их нет — порядок dewikt
        own = {**line, **{s: ctx['other'][s].get(lemma, []) for s in ('enwikt', 'ruwikt')}}
        out: dict[str, Any] = {'gender': lexicon.ordered(nouns.genders(e), own, 'gender', v['gender']),
               # основная форма первой — то же правило и те же фразы, что у проверки
               'plural': words.main_first(nouns.plural_forms(e, line), e['plural'], [[x['plural'] for x in own[s]] for s in ('enwikt', 'ruwikt')],
                                          ctx['seen'].get(rid, {}), corpus=line.get('corpus'), other={lemma, *e['gen_sg']}),
               'gen_sg': lexicon.ordered(e['gen_sg'], own, 'gen_sg', v['gen_sg'])}
        if e['number'] == 'pl':
            out['number'] = 'pl'
        return out

    def skips(self, w, line):
        r = nouns.rare_plural(w, line)
        return {'plural': r} if r else {}


POS = Noun()


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
