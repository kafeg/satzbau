"""Вопросительное слово: объявление части речи для общего конвейера lib/lexicon.py.

Список лемм — `tools/questions_seed.yaml`. В dewikt вопросительное слово — местоимение (was, wer, welcher) или
наречие (wo, wann, womit); вопросительная запись — с пометой «Interrogativ…» или «Frage…» у записи или значения,
у wie — в тексте значения. Форм нет (lexicon.Bare).
"""
import lexicon
from checks import questions

DUMP = ('pron', 'adv')


def interrogative(r):
    if 'Interrogativ' in (r.get('pos_title') or ''):
        return True
    for s in r.get('senses') or []:
        tags = ' '.join((s.get('tags') or []) + (s.get('raw_tags') or []))
        if 'nterrogativ' in tags or 'Frage' in tags or 'Interrogativ' in ' '.join(s.get('glosses') or []):
            return True
    return False


class Question(lexicon.Bare):
    key, name, wikt = 'q', 'questions', 'pron'
    # в дампах вопросительное слово — pron или adv; в базе — своя часть речи
    wikts, db = DUMP, 'question'
    check = questions

    def takes(self, upos, morph):
        return upos in ('ADV', 'PRON', 'DET') and 'PronType=Int' in morph

    def entry(self, r, wanted):
        ok = r.get('pos') in DUMP and r['word'] in wanted and not lexicon.is_form_of(r) and interrogative(r)
        return self.wikt if ok else None

    def other(self, r, wanted):
        # в enwikt welcher — det
        return r.get('pos') in DUMP + ('det',) and r['word'] in wanted and not lexicon.is_form_of(r)


POS = Question()
