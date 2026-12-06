#!/usr/bin/env python3
"""Импорт оборотов — общий конвейер tools/lexicon.py; здесь только то, что объявляет оборот.

  python3 -I tools/import_formulas.py   выписки — заново, в words/formulas — только новые записи (lexicon.merge)

Список — `tools/formulas_seed.yaml`. Оборот — приветствие или прощание (категория dewikt «Grußformel (Deutsch)»: phrase,
intj) или ответная частица (pos_title «Antwortpartikel»: ja, danke); бывает из нескольких слов (guten Tag). Форм нет
(lexicon.Bare). Токены фраз к обороту не привязаны: разметка видит в «Guten Tag» прилагательное и существительное;
пример ищется по словам подряд (tools/examples.py).
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402
from checks import formulas  # noqa: E402

GREETING = 'Grußformel (Deutsch)'
OTHER = ('phrase', 'intj', 'particle', 'adv')


def formula(r):
    return GREETING in (r.get('categories') or []) or r.get('pos_title') == 'Antwortpartikel'


class Formula(lexicon.Bare):
    key, name, wikt = 'f', 'formulas', 'phrase'
    # в базе — своя часть речи: phrase в приложении — раздел «Фразы»
    db = 'formula'
    linked = False
    check = formulas

    def entry(self, r, wanted):
        return self.wikt if r['word'] in wanted and formula(r) and not lexicon.is_form_of(r) else None

    def other(self, r, wanted):
        return r.get('pos') in OTHER and r['word'] in wanted and not lexicon.is_form_of(r)

    def prefer(self, es):
        return es[:1]


POS = Formula()


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
