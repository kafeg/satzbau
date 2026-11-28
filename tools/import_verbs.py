#!/usr/bin/env python3
"""Импорт глаголов — общий конвейер tools/lexicon.py; здесь только то, что объявляет глагол.

  python3 -I tools/import_verbs.py      выписки — заново, в words/verbs — только новые записи (lexicon.merge)

Список лемм — глаголы ручного отбора v1 (`git show v1:content/build/verbs.json`) и tools/verbs_seed.yaml
(docs/data-model.md, «Глагол: список»). Порядок форм учитывает фразы sentences/tatoeba; после пересборки
фраз основную форму в words/ ставит tools/main_forms.py, без импорта.
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon, srcs  # noqa: E402
from checks import verbs  # noqa: E402
from srcs import IMP, PERSONS  # noqa: E402

SLOTS = PERSONS + ('past', 'pp', 'aux') + IMP


def flat(v):
    """Разбор srcs → плоские поля выписки: 1s…3p, du, ihr, Sie, past, pp, aux."""
    out = {p: v['pres'][p] for p in PERSONS}
    out.update({k: v['imp'][k] for k in IMP}, past=v['past'], pp=v['pp'], aux=v['aux'])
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

    def facts(self, r, kind):
        v = srcs.ruwikt_verb(r) if kind == 'ruwikt' else srcs.verb_forms(r, kind)
        return flat(v), ({'refl': v['refl']} if kind == 'dewikt' else {})

    def extra(self, lemmas):
        lt = srcs.ltdict_verbs()
        return {'ltdict': {l: [dict(flat(lt[l]), sep=lt[l]['sep'], weak=lt[l]['weak'], mod=lt[l]['mod'])]
                           for l in lemmas if l in lt}}

    def fields(self, rid, e, lemma, line, ctx):
        w = {'id': rid}
        def get(k):
            return verbs.order(w, line, k, lexicon.dewikt_or(e, line, k), ctx['seen'])
        pres = [get(p) for p in PERSONS]
        du, ihr = get('du'), get('ihr')
        return {'pres': pres, 'past': get('past'), 'pp': get('pp'), 'aux': get('aux'),
                'sep': bool(pres[2]) and ' ' in pres[2][0], 'imp': [du, ihr, verbs.imp_sie(pres[5], e['Sie'], du or ihr)]}


POS = Verb()


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
