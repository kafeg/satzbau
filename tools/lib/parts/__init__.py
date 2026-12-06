"""Части речи: одно место для импорта, проверки (verify.py), базы (build.py) и фраз. Порядок — порядок колонок базы."""
from parts import adjs, conjs, formulas, nouns, questions, verbs

PARTS = [nouns.POS, verbs.POS, adjs.POS, conjs.POS, questions.POS, formulas.POS]
