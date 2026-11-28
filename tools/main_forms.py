#!/usr/bin/env python3
"""Основная форма — первой прямо в words/, без импорта: после пересборки фраз счёт во фразах меняется,
и порядок значений (words.main_first) нужно поставить заново. Клетки из `decided` не трогает.

  python3 -I tools/main_forms.py        пишет words/<pos>/ и печатает, что переставлено
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402
from checks.words import load_evidence, load_words  # noqa: E402


def main():
    for pos in lexicon.parts():
        ws, ev = load_words(pos.name), load_evidence(pos.name)
        seen, moved = pos.check.seen(ws), []
        for w in ws:
            e = ev.get(w['lemma'])
            if not e:
                continue
            vals = pos.check.values(w)
            for field in pos.check.VOICES:
                xs = vals.get(field)
                if not xs or len(xs) < 2 or field in w['decided']:
                    continue
                want = pos.check.order(w, e, field, xs, seen)
                if want is not None and want != xs:
                    moved.append(f'{w["id"]} {field}: {xs} → {want}')
                    xs[:] = want  # values — те же списки, что в записи
        if moved:
            lexicon.dump_words(ws, pos.name)
        print(f'{pos.name}: переставлено {len(moved)}')
        for m in moved:
            print('  ' + m)


if __name__ == '__main__':
    main()
