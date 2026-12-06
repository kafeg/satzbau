#!/usr/bin/env python3
"""Отчёт о переводах-ответах «Слов» (docs/ex-words.md, «Данные»): перевод из LLM и первый перевод, общий у нескольких
слов курса (письмом засчитывается любое из них, экран показывает, какое ждали). Ничего не меняет: правки — в words/ с источником, совпадение оставить — decided.ru_same с причиной.

  python3 -I tools/ru_report.py       одна строка: сколько
  python3 -I tools/ru_report.py -v    списком
"""
import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from translations import report  # noqa: E402

if __name__ == '__main__':
    report('-v' in sys.argv)
