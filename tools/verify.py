#!/usr/bin/env python3
"""Проверка базы слов по выпискам evidence/: каждый факт подтверждён источниками или `decided`.

  python3 -I tools/verify.py          проверка, код 1 при ошибке
  python3 -I tools/verify.py -v       со списком всех ошибок, а не первых по 10 на вид
  python3 -I tools/verify.py --full   ещё и пересобрать выписки из data/raw и сверить с evidence/ (минуты)
"""
import collections, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from checks import nouns, rules, sentences, themes, verbs  # noqa: E402
from checks.words import load_evidence, load_words  # noqa: E402


def full(errors):
    """Выписки, пересобранные импортом из data/raw, совпадают с evidence/: их не правили руками."""
    import import_nouns, import_verbs, wordfiles
    for name, mod in (('nouns', import_nouns), ('verbs', import_verbs)):
        lines = mod.build()[1]
        path = os.path.join(wordfiles.ROOT, 'evidence', f'{name}.jsonl')
        have = open(path, encoding='utf-8').read().splitlines()
        want = wordfiles.evidence_text(lines).splitlines()
        bad = [w.split('"', 4)[3] for h, w in zip(have, want) if h != w] + (['число строк'] if len(have) != len(want) else [])
        for b in bad:
            errors[f'evidence-{name}'].append(f'{b}: выписка не совпадает с источниками')


def main():
    verbose = '-v' in sys.argv
    errors, warnings = collections.defaultdict(list), collections.defaultdict(list)
    def err(kind, w, msg):
        errors[kind].append(f'{w["id"]}: {msg}')
    def warn(kind, w, msg):
        warnings[kind].append(f'{w["id"]}: {msg}')
    words = load_words('nouns')
    ev = load_evidence('nouns')
    seen = nouns.phrase_plurals()
    vs = load_words('verbs')
    vev = load_evidence('verbs')
    vseen = verbs.phrase_forms()
    ids = collections.Counter(w.get('id') for w in words + vs)
    for i, n in ids.items():
        if n > 1:
            errors['id-dup'].append(f'{i}: {n} раз')
    for w in words:
        # вне курса (level: null) — справочные значения из dewikt: строгая проверка только у курса
        soft = w.get('level') is None
        nouns.check_noun(w, ev.get(w.get('lemma')), warn if soft else err, warn, seen)
    for w in vs:
        soft = w.get('level') is None
        verbs.check_verb(w, vev.get(w.get('lemma')), warn if soft else err, warn, vseen)
    if '--full' in sys.argv:
        full(errors)
    n = sentences.check_sentences(set(ids), errors)
    n_themes = themes.check_themes(words, errors)
    n_hints = rules.check_rules(words, errors, warnings)
    for name, ws in (('существительных', words), ('глаголов', vs)):
        lv = collections.Counter(w.get('level') for w in ws)
        print(f'{name}: {len(ws)} (A1 {lv["A1"]}, A2 {lv["A2"]}, B1 {lv["B1"]}, вне курса {lv[None]})')
    print(f'тем: {n_themes}; фраз: {n}; подсказок: {n_hints}')
    total = sum(map(len, errors.values()))
    for kind, xs in sorted(warnings.items()):
        print(f'предупреждение {kind}: {len(xs)}')
        for x in xs if verbose else xs[:3]:
            print('  ' + x)
    for kind, xs in sorted(errors.items()):
        print(f'\n{kind}: {len(xs)}')
        for x in xs if verbose else xs[:10]:
            print('  ' + x)
    print(f'\nошибок: {total}' if total else '\nвсё подтверждено')
    sys.exit(1 if total else 0)


if __name__ == '__main__':
    main()
