#!/usr/bin/env python3
"""Выписка произношения слов курса для алфавита (docs/ex-alphabet.md): IPA из `dewikt` и `enwikt`.

  python3 -I tools/import_ipa.py

Пишет evidence/ipa.jsonl: лемма слова курса и все разные транскрипции каждого источника, как в нём написаны.
Нужны data/raw (tools/fetch.py). Выписка в git: build.py и verify.py работают по ней без сети.
"""
import json, os, sys


sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import srcs, wordfiles  # noqa: E402

OUT = os.path.join(srcs.ROOT, 'evidence', 'ipa.jsonl')
FILES = {'dewikt': 'dewikt.jsonl.gz', 'enwikt': 'kaikki-de.jsonl'}


def course():
    """Леммы слов курса (level не null) всех частей речи."""
    return {w['lemma'] for w in wordfiles.course()}


def ipas(name, wanted):
    out = {}
    for r in srcs.jsonl(srcs.raw(FILES[name])):
        w = r.get('word')
        if w not in wanted:
            continue
        xs = out.setdefault(w, [])
        for s in r.get('sounds', []):
            x = (s.get('ipa') or '').strip()
            if x and x not in xs:
                xs.append(x)
    return out


def main():
    wanted = course()
    by = {name: ipas(name, wanted) for name in FILES}
    with open(OUT, 'w', encoding='utf-8') as f:
        for lemma in sorted(wanted):
            row = {'lemma': lemma, **{name: by[name].get(lemma, []) for name in FILES}}
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    both = sum(1 for lemma in wanted if by['dewikt'].get(lemma) and by['enwikt'].get(lemma))
    print(f'слов курса: {len(wanted)}, IPA в обоих источниках: {both}')


if __name__ == '__main__':
    main()
