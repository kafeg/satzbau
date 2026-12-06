#!/usr/bin/env python3
"""Импорт союзов — общий конвейер tools/lexicon.py; здесь только то, что объявляет союз.

  python3 -I tools/import_conjs.py      выписки — заново, в words/conjs — только новые записи (lexicon.merge)

Список лемм — `tools/conjs_seed.yaml`, форм у союза нет (lexicon.Bare).
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402
from checks import conjs  # noqa: E402


class Conj(lexicon.Bare):
    key, name, wikt = 'c', 'conjs', 'conj'
    # в приложении conj — id упражнения «Спряжение»
    db = 'conjunction'
    # oder в dewikt — particle с тегом conj
    wikts = ('conj', 'particle')
    upos = ('CCONJ', 'SCONJ')
    check = conjs

    def entry(self, r, wanted):
        mine = r.get('pos') == 'conj' or r.get('pos') == 'particle' and 'conj' in (r.get('tags') or [])
        return self.wikt if mine and r['word'] in wanted and not lexicon.is_form_of(r) else None

    def prefer(self, es):
        # weil — Subjunktion и Konjunktion (разговорное «weil» с главным предложением): одно слово, перевод один
        return es[:1]


POS = Conj()


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
