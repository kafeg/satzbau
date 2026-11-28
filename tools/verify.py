#!/usr/bin/env python3
"""Проверка базы слов по выпискам evidence/: каждый факт подтверждён источниками или `decided`.

  python3 -I tools/verify.py          проверка, код 1 при ошибке
  python3 -I tools/verify.py -v       со списком всех ошибок, а не первых по 10 на вид
  python3 -I tools/verify.py --full   ещё и пересобрать выписки из data/raw и сверить с evidence/ (минуты)
"""
import collections, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from checks import nouns, rules, sentences, themes, verbs  # noqa: E402
from checks.words import check_word as words_check, load_evidence, load_words  # noqa: E402


DECISIONS = {'id', 'lemma', 'level', 'sense', 'skip', 'decided'}


def full(errors):
    """Импорт по data/raw (без записи) даёт те же выписки evidence/ строка в строку и те же слова words/:
    каждая клетка-факт совпадает, кроме клеток в `decided`; level, sense, skip — решения, порядок значений
    проверяет main_first. Так рефакторинг конвейера и ручные правки без причины видны сразу."""
    import import_nouns, import_verbs, lexicon
    for name, mod, spec in (('nouns', import_nouns, nouns), ('verbs', import_verbs, verbs)):
        records, lines = mod.build()[:2]
        path = os.path.join(lexicon.ROOT, 'evidence', f'{name}.jsonl')
        have = open(path, encoding='utf-8').read().splitlines()
        want = lexicon.evidence_text(lines).splitlines()
        bad = [w.split('"', 4)[3] for h, w in zip(have, want) if h != w] + (['число строк'] if len(have) != len(want) else [])
        for b in bad:
            errors[f'evidence-{name}'].append(f'{b}: выписка не совпадает с источниками')
        words = {w['id']: w for w in load_words(name)}
        for i in sorted(set(words) ^ {r['id'] for r in records}):
            errors[f'import-{name}'].append(f'{i}: запись есть только в {"words" if i in words else "импорте"}')
        for r in records:
            w = words.get(r['id'])
            if not w:
                continue
            # клетки части речи (у глагола — лица и Imperativ по отдельности) вместо целых списков
            a, b = {**r, **spec.values(r)}, {**w, **spec.values(w)}
            for k in sorted((set(a) | set(b)) - {'pres', 'imp'}):
                if k in DECISIONS or k in w['decided']:
                    continue
                x, y = a.get(k), b.get(k)
                if isinstance(x, list) and isinstance(y, list) and all(isinstance(v, str) for v in x + y):
                    x, y = sorted(x), sorted(y)
                if x != y:
                    errors[f'import-{name}'].append(f'{r["id"]}: {k} {b.get(k)} ≠ импорт {a.get(k)} и нет в decided')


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
        words_check(w, ev.get(w.get('lemma')), nouns, warn if soft else err, warn, seen)
    for w in vs:
        soft = w.get('level') is None
        words_check(w, vev.get(w.get('lemma')), verbs, warn if soft else err, warn, vseen)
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
