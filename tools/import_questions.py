#!/usr/bin/env python3
"""Импорт вопросительных слов — общий конвейер tools/lexicon.py; здесь только то, что объявляет вопросительное слово.

  python3 -I tools/import_questions.py  выписки — заново, в words/questions — только новые записи (lexicon.merge)

Список лемм — `tools/questions_seed.yaml`. В dewikt вопросительное слово — местоимение (was, wer, welcher) или
наречие (wo, wann, womit); вопросительная запись — с пометой «Interrogativ…» или «Frage…» у записи или значения,
у wie — в тексте значения. Форм нет (lexicon.Bare).
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402
from checks import questions  # noqa: E402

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


def build():
    return lexicon.build(POS)


if __name__ == '__main__':
    lexicon.main(POS)
