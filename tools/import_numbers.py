#!/usr/bin/env python3
"""Выписка числительных для чисел (docs/ex-num.md): записи `dewikt` с частью речи num, чья первая глосса — о количественном
числе («die Kardinalzahl zwischen sechsundvierzig und achtundvierzig»).

  python3 -I tools/import_numbers.py

Пишет evidence/numbers.jsonl: слово и первая глосса, как в источнике. По ней tools/lib/nums.py проверяет правило сборки
(соседи в глоссе — числа на единицу меньше и больше). Нужны data/raw (tools/fetch.py).
"""
import json, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import lexicon, srcs  # noqa: E402

OUT = os.path.join(srcs.ROOT, 'evidence', 'numbers.jsonl')


def main():
    rows = {}
    for r in srcs.jsonl(srcs.raw('dewikt.jsonl.gz')):
        if r.get('lang_code') != 'de' or r.get('pos') != 'num' or lexicon.is_form_of(r):
            continue
        gloss = next((g for s in r.get('senses', []) for g in (s.get('glosses') or [])[:1]), '')
        # sechs: «die Zahl zwischen fünf und sieben» — без слова Kardinalzahl
        if ('Kardinalzahl' in gloss or 'Zahl zwischen' in gloss) and r['word'] not in rows:
            rows[r['word']] = gloss
    with open(OUT, 'w', encoding='utf-8') as f:
        for w in sorted(rows):
            f.write(json.dumps({'word': w, 'gloss': rows[w]}, ensure_ascii=False) + '\n')
    print(f'количественных числительных dewikt: {len(rows)}')


if __name__ == '__main__':
    main()
