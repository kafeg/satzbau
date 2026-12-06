#!/usr/bin/env python3
"""Импорт прилагательных — общий конвейер tools/lexicon.py; здесь только то, что объявляет прилагательное.

  python3 -I tools/import_adjs.py       выписки — заново, в words/adjs — только новые записи (lexicon.merge)

Список лемм — прилагательные ручного отбора v1 (`git show v1:content/build/adjs.json`) и `tools/adjs_seed.yaml`.
Форм пока нет (tools/checks/adjs.py): запись — лемма, перевод, частотность и уровень.
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402
from checks import adjs  # noqa: E402


class Adj(lexicon.Pos):
    key, name, wikt = 'a', 'adjs', 'adj'
    upos = ('ADJ', 'ADV')
    check = adjs
    dewikt_keys = ('ru', 'en', 'de_gloss')

    def takes(self, upos, morph):
        # сказуемым или наречием (das ist gut, er läuft schnell) spaCy ставит ADV, но со степенью — у наречий её нет
        return upos == 'ADJ' or upos == 'ADV' and 'Degree=' in morph

    def seed(self):
        """Отбор v1, потом tools/adjs_seed.yaml: уровень и подсказка значения — решения (docs/data-model.md)."""
        out = lexicon.v1('content/build/adjs.json')
        for lv, ws in lexicon.seed_yaml('adjs_seed.yaml').items():
            for w, ru in ws.items():
                out.setdefault(w, {'w': w, 'lv': lv})['ru'] = ru
        return out

    def facts(self, r, kind):
        return {}, {}

    def fields(self, rid, e, lemma, line, ctx):
        return {}


POS = Adj()


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
