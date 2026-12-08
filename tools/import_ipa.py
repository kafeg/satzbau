#!/usr/bin/env python3
"""Выписка произношения слов курса и слов готовых фраз (docs/ex-alphabet.md, docs/ex-phrasebook.md): IPA из `dewikt` и `enwikt`.

  python3 -I tools/import_ipa.py

Пишет evidence/ipa.jsonl: лемма слова курса или слово фразы, как написано, и все разные транскрипции каждого источника,
как в нём написаны.
Нужны data/raw (tools/fetch.py). Выписка в git: build.py и verify.py работают по ней без сети.
"""
import json, os, sys


sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import course, letters, srcs, wordfiles  # noqa: E402

OUT = os.path.join(srcs.ROOT, 'evidence', 'ipa.jsonl')
FILES = {'dewikt': 'dewikt.jsonl.gz', 'enwikt': 'kaikki-de.jsonl'}


def lemmas():
    """Леммы слов курса (level не null) всех частей речи."""
    return {w['lemma'] for w in wordfiles.course()}


def said():
    """Слова готовых фраз модулей: первое — и со строчной (letters.tokens)."""
    return {a for _, _, m in course.load() for p in m.get('phrases', []) for alts in letters.tokens(p['de']) for a in alts}


def ipas(name, want):
    out = {}
    for r in srcs.jsonl(srcs.raw(FILES[name])):
        w = r.get('word')
        if w not in want:
            continue
        xs = out.setdefault(w, [])
        for s in r.get('sounds', []):
            x = (s.get('ipa') or '').strip()
            if x and x not in xs:
                xs.append(x)
    return out


def main():
    mine = lemmas()
    want = mine | said()
    by = {name: ipas(name, want) for name in FILES}
    with open(OUT, 'w', encoding='utf-8') as f:
        for lemma in sorted(want):
            # слово фразы без IPA (Mein — есть mein) — без строки
            if lemma not in mine and not any(by[name].get(lemma) for name in FILES):
                continue
            row = {'lemma': lemma, **{name: by[name].get(lemma, []) for name in FILES}}
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    both = sum(1 for lemma in want if by['dewikt'].get(lemma) and by['enwikt'].get(lemma))
    print(f'слов: {len(want)}, IPA в обоих источниках: {both}')


if __name__ == '__main__':
    main()
