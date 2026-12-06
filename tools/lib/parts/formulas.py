"""Оборот: объявление части речи для общего конвейера lib/lexicon.py.

Список — `tools/formulas_seed.yaml`. Оборот — приветствие или прощание (категория dewikt «Grußformel (Deutsch)»: phrase,
intj) или ответная частица (pos_title «Antwortpartikel»: ja, danke); бывает из нескольких слов (guten Tag). Форм нет
(lexicon.Bare). Токены фраз к обороту не привязаны: разметка видит в «Guten Tag» прилагательное и существительное;
пример ищется по словам подряд (tools/examples.py).
"""
import lexicon
from checks import formulas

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
