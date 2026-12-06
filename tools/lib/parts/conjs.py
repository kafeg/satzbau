"""Союз: объявление части речи для общего конвейера lib/lexicon.py.

Список лемм — `tools/conjs_seed.yaml`, форм у союза нет (lexicon.Bare).
"""
import lexicon
from checks import conjs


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
