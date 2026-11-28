#!/usr/bin/env python3
"""Импорт глаголов — общий конвейер tools/lexicon.py; здесь только то, что объявляет глагол.

  python3 -I tools/import_verbs.py      ⚠ перезаписывает words/verbs и стирает решения: сейчас не запускать

Список лемм — глаголы ручного отбора v1 (`git show v1:content/build/verbs.json`) и tools/verbs_seed.yaml
(docs/data-model.md, «Глагол: список»). Ранги — из общей таблицы data/work (её строит import_nouns.py).
Порядок форм учитывает фразы sentences/tatoeba: после import_sentences.py импорт прогоняют ещё раз.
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
    sources = ('enwikt', 'ruwikt', 'ltdict')
    keep = SLOTS
    glosses_skip_form_of = True
    ruwikt_senses = None      # у ruwikt значения не совпадают с dewikt по номерам: берём все
    partial_ru = True
    en_by_ru = True

    def seed(self):
        """Отбор v1, потом tools/verbs_seed.yaml: уровень и подсказка значения — решения (docs/data-model.md)."""
        out = {w: {'lv': v['lv'], 'ru': v.get('ru')} for w, v in lexicon.v1('content/build/verbs.json').items()}
        for lv, ws in lexicon.seed_yaml('verbs_seed.yaml').items():
            for w, ru in ws.items():
                out.setdefault(w, {'lv': lv, 'ru': ru})
        return out

    def facts(self, r, kind):
        v = srcs.ruwikt_verb(r) if kind == 'ruwikt' else srcs.verb_forms(r, kind)
        return flat(v), ({'refl': v['refl']} if kind == 'dewikt' else {})

    def extra(self, lemmas):
        lt = srcs.ltdict_verbs()
        return {'ltdict': {l: [dict(flat(lt[l]), sep=lt[l]['sep'], weak=lt[l]['weak'], mod=lt[l]['mod'])]
                           for l in lemmas if l in lt}}

    def taught_score(self, e, info, ruwikt):
        # по первому слову перевода отбора: «снимать деньги» — «снимать»
        mine = {srcs.norm(x.split()[0]) for x in srcs.ru_items(info.get('ru') or '')}
        return (len(mine & {srcs.norm(x) for v in e['ru'].values() for x in v}),)

    def seen(self):
        return verbs.phrase_forms()

    def fields(self, rid, e, lemma, line, ctx):
        w = {'id': rid}
        def get(k):
            # пусто у dewikt (таблица возвратного съехала) — значения enwikt
            xs = e[k] or [x for o in line['enwikt'] for x in o.get(k, [])]
            return verbs.order(w, line, k, list(dict.fromkeys(xs)), ctx['seen'])
        pres = [get(p) for p in PERSONS]
        return {'pres': pres, 'past': get('past'), 'pp': get('pp'), 'aux': get('aux'),
                'sep': bool(pres[2]) and ' ' in pres[2][0],
                'imp': [get('du'), get('ihr'), [x for x in e['Sie'] if x in {verbs.sie(y) for y in pres[5]}]]}


VERB = Verb()


def build():
    return lexicon.build(VERB)


if __name__ == '__main__':
    lexicon.main(VERB)
