#!/usr/bin/env python3
"""Импорт слов части речи — общий конвейер lib/lexicon.py, объявление части речи — lib/parts/<имя>.py.

  python3 -I tools/import_words.py nouns   выписки — заново, в words/nouns — только новые записи (lexicon.merge)

Имя — nouns, verbs, adjs, conjs, questions, formulas (parts.PARTS).
"""
import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import lexicon  # noqa: E402
from parts import PARTS  # noqa: E402

if __name__ == '__main__':
    by = {p.name: p for p in PARTS}
    if len(sys.argv) != 2 or sys.argv[1] not in by:
        sys.exit(f'имя части речи: {", ".join(by)}')
    lexicon.main(by[sys.argv[1]], PARTS)
