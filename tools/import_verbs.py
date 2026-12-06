#!/usr/bin/env python3
"""Импорт глаголов — общий конвейер tools/lexicon.py; здесь только то, что объявляет глагол.

  python3 -I tools/import_verbs.py      выписки — заново, в words/verbs — только новые записи (lexicon.merge)

Список лемм — глаголы ручного отбора v1 (`git show v1:content/build/verbs.json`) и tools/verbs_seed.yaml
(docs/data-model.md, «Глагол: список»). Порядок форм учитывает фразы sentences/tatoeba; после пересборки
фраз основную форму в words/ ставит tools/main_forms.py, без импорта.
"""
import os, sys
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon, srcs  # noqa: E402
from checks import verbs, words  # noqa: E402
from srcs import IMP, PAST, PERSONS  # noqa: E402

SLOTS = PERSONS + PAST + ('pp', 'aux') + IMP
KJ2 = srcs.KJ2


def flat(v):
    """Разбор srcs → плоские поля выписки: 1s…3p, past1s…past3p, du, ihr, Sie, pp, aux."""
    out = {p: v['pres'][p] for p in PERSONS}
    out.update({'past' + p: v['past'][p] for p in PERSONS})
    out.update({k: v['imp'][k] for k in IMP}, pp=v['pp'], aux=v['aux'])
    return out


class Verb(lexicon.Pos):
    key, name, wikt = 'v', 'verbs', 'verb'
    upos = ('VERB', 'AUX')
    check = verbs
    columns = {'pres': 'json', 'past': 'json', 'pp': 'json', 'aux': 'json', 'sep': 'bool', 'imp': 'json'}
    sources = ('enwikt', 'ruwikt', 'ltdict')
    keep = SLOTS
    glosses_skip_form_of = True
    ruwikt_senses = None      # у ruwikt значения не совпадают с dewikt по номерам: берём все
    partial_ru = True
    en_by_ru = True
    ru_labels = True
    taught_first_word = True

    def seed(self):
        """Отбор v1, потом tools/verbs_seed.yaml: уровень и подсказка значения — решения (docs/data-model.md);
        подсказка из файла сильнее подсказки v1."""
        out = {w: {'lv': v['lv'], 'ru': v.get('ru')} for w, v in lexicon.v1('content/build/verbs.json').items()}
        for lv, ws in lexicon.seed_yaml('verbs_seed.yaml').items():
            for w, ru in ws.items():
                # глагол отбора v1 в файле — поправка значения: уровень остаётся из v1
                out.setdefault(w, {'lv': lv})['ru'] = ru
        return out

    def match(self, e, cands, line):
        # у омонима (schuf / schaffte; zog hin с sein / haben) значение — в записи источника с теми же формами
        return verbs.same_forms(verbs.main_forms(e), cands) if verbs.homonym(line) else cands

    def freedict_votes(self, line):
        return not verbs.homonym(line)

    def entry(self, r, wanted):
        # своя запись dewikt у möchten без форм: записи — от основы (fallback)
        return None if r['word'] in KJ2 else super().entry(r, wanted)

    def facts(self, r, kind):
        v = srcs.ruwikt_verb(r) if kind == 'ruwikt' else srcs.verb_forms(r, kind)
        tail: dict[str, Any] = {'refl': v['refl']} if kind == 'dewikt' else {}
        if kind != 'ruwikt' and r['word'] in KJ2.values():
            tail['kj2'] = srcs.verb_kj2(r, kind)
        return flat(v), tail

    def extra(self, lemmas):
        lt = srcs.ltdict_verbs()
        out = {l: [dict(flat(lt[l]), sep=lt[l]['sep'], weak=lt[l]['weak'], mod=lt[l]['mod'])] for l in lemmas if l in lt}
        for l, base in KJ2.items():
            if l in lemmas and base in lt:
                out[l] = [dict(kj2_forms(lt[base]['kj2']), sep='', weak=False, mod=lt[base]['mod'])]
        return {'ltdict': out}

    def fallback(self, lemma, info, dew, other):
        if lemma not in KJ2:
            return None
        base = KJ2[lemma]
        es = [e for e in dew.get(base, []) if e.get('kj2', {}).get('senses')]
        if not es:
            return None
        e = es[0]
        senses = e['kj2']['senses']
        mine = dict(kj2_forms(e['kj2']['pres']), ru={i: e['ru'][i] for i, _ in senses if i in e.get('ru', {})}, en={},
                    de_gloss=[g for _, g in senses], refl=False)
        en = [dict(kj2_forms(x['kj2']['pres']), en=[g for _, g in x['kj2']['senses']])
              for x in other['enwikt'].get(base, []) if x.get('kj2', {}).get('senses')]
        return [mine], {'enwikt': en}, {'from': f'{base}, Konjunktiv II', 'note': f'{lemma} ← Konjunktiv II у {base}'}

    def marks(self, r, e):
        return srcs.dewikt_marks(r, [x for k in verbs.MARKED for x in e[k]], False)

    def fields(self, rid, e, lemma, line, ctx):
        # формы клеток без помет; порядок — потом: правилу нужен весь набор клеток (форма в двух клетках — fischt)
        xs = {k: [x for x in lexicon.dewikt_or(e, line, k) if x not in (words.marked(line, e, k) if k in verbs.MARKED else {})]
              for k in PERSONS + PAST + ('pp', 'aux', 'du', 'ihr')}
        w = {'id': rid, 'lemma': lemma, 'pres': [xs[p] for p in PERSONS], 'imp': [xs['du'], xs['ihr'], []],
             'past': [xs[k] for k in PAST], 'pp': xs['pp'], 'aux': xs['aux']}
        def get(k):
            return verbs.order(w, line, k, xs[k], ctx['seen'])
        pres = [get(p) for p in PERSONS]
        du, ihr = get('du'), get('ihr')
        return {'pres': pres, 'past': [get(k) for k in PAST], 'pp': get('pp'), 'aux': get('aux'),
                'sep': bool(pres[2]) and ' ' in pres[2][0], 'imp': [du, ihr, verbs.imp_sie(pres[5], e['Sie'], du or ihr)]}


def kj2_forms(pres):
    """Konjunktiv II по лицам → поля выписки, как у Präsens: Imperativ, Präteritum, Partizip II и вспомогательного нет."""
    return {**{p: list(pres[p]) for p in PERSONS}, **{k: [] for k in IMP + PAST}, 'pp': [], 'aux': []}


POS = Verb()


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
