#!/usr/bin/env python3
"""Проверка базы слов по выпискам evidence/: каждый факт подтверждён источниками или `decided`.

  python3 -I tools/verify.py          проверка, код 1 при ошибке
  python3 -I tools/verify.py -v       со списком всех ошибок, а не первых по 10 на вид
  python3 -I tools/verify.py --full   ещё и пересобрать выписки из data/raw и сверить с evidence/ (минуты)
"""
import collections, glob, json, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import cells, letters, lexicon, media, nums, past, wordfiles  # noqa: E402
from checks import course, rules, sentences, themes  # noqa: E402
from checks.words import check_distinct, check_word as words_check  # noqa: E402
from parts import PARTS  # noqa: E402
from srcs import ROOT, ru_items  # noqa: E402
from verb_facts import verb_facts  # noqa: E402


DECISIONS = {'id', 'lemma', 'level', 'sense', 'skip', 'decided'}


def full(errors):
    """Импорт по data/raw (без записи) даёт те же выписки evidence/ строка в строку и те же слова words/:
    каждая клетка-факт совпадает вместе с порядком (первая — основная), кроме клеток в `decided`;
    level, sense, skip — решения. Так рефакторинг конвейера и ручные правки без причины видны сразу."""
    for pos in PARTS:
        name, spec = pos.name, pos.check
        records, lines = lexicon.build(pos, PARTS)[:2]
        path = os.path.join(lexicon.ROOT, 'evidence', f'{name}.jsonl')
        have = open(path, encoding='utf-8').read().splitlines()
        want = wordfiles.evidence_text(lines).splitlines()
        bad = [w.split('"', 4)[3] for h, w in zip(have, want) if h != w] + (['число строк'] if len(have) != len(want) else [])
        for b in bad:
            errors[f'evidence-{name}'].append(f'{b}: выписка не совпадает с источниками')
        words = {w['id']: w for w in wordfiles.load(name)}
        for i in sorted(set(words) ^ {r['id'] for r in records}):
            errors[f'import-{name}'].append(f'{i}: запись есть только в {"words" if i in words else "импорте"}')
        for r in records:
            w = words.get(r['id'])
            if not w:
                continue
            # клетки части речи (у глагола — лица Präsens, Präteritum и Imperativ по отдельности) вместо целых списков
            a, b = {**r, **spec.values(r)}, {**w, **spec.values(w)}
            for k in sorted((set(a) | set(b)) - {'pres', 'past', 'imp'}):
                if k not in DECISIONS and k not in w['decided'] and a.get(k) != b.get(k):
                    errors[f'import-{name}'].append(f'{r["id"]}: {k} {b.get(k)} ≠ импорт {a.get(k)} и нет в decided')


def main():
    verbose = '-v' in sys.argv
    errors, warnings = collections.defaultdict(list), collections.defaultdict(list)
    def err(kind, w, msg):
        errors[kind].append(f'{w["id"]}: {msg}')
    def warn(kind, w, msg):
        warnings[kind].append(f'{w["id"]}: {msg}')
    by = {}
    for pos in PARTS:
        ws, ev = wordfiles.load(pos.name), wordfiles.evidence(pos.name)
        by[pos.name] = ws
        seen = pos.check.seen(ws)
        for w in ws:
            # вне курса (level: null) — справочные значения из dewikt: строгая проверка только у курса
            soft = w.get('level') is None
            words_check(w, ev.get(w.get('lemma') or ''), pos.check, warn if soft else err, warn, seen)
        check_distinct(pos.name, ws, err, warn)
    ids = collections.Counter(w.get('id') for ws in by.values() for w in ws)
    for i, n in ids.items():
        if n > 1:
            errors['id-dup'].append(f'{i}: {n} раз')
    # темы — только у существительных (docs/app.md, «Глагол в приложении»); правила — у всех частей речи
    if '--full' in sys.argv:
        full(errors)
    n = sentences.check_sentences(set(ids), errors)
    agree = sentences.check_gender_links(by['nouns'], errors)
    n_themes = themes.check_themes([w for ws in by.values() for w in ws], errors)
    n_hints = rules.check_rules([w for ws in by.values() for w in ws], errors, warnings)
    check_refl(by['verbs'], errors)
    n_letters = letters.check(errors)
    learn = {w['id']: w for ws in by.values() for w in ws if w.get('level')}
    n_modules = course.check(learn, [r['id'] for r in letters.records()], letters.sources(), errors)
    n_cells = cells.check(errors)
    n_num = nums.check(errors)
    n_past = past.check(errors)
    n_media = media.check(errors)
    for name, ws in by.items():
        lv = collections.Counter(w.get('level') for w in ws)
        print(f'{name}: {len(ws)} (A1 {lv["A1"]}, A2 {lv["A2"]}, B1 {lv["B1"]}, вне курса {lv[None]})')
    print(f'род артикля = род слова: {agree:.2%}')
    print(f'модулей: {n_modules}; тем: {n_themes}; фраз: {n}; подсказок: {n_hints}; букв и сочетаний: {n_letters}; клеток правила: {n_cells}; ступеней чисел: {n_num[0]}, слов в словаре {n_num[1]}, сверено по глоссе {n_num[2]}; '
          f'глаголов в Präteritum: {n_past}; записей: {n_media}')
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


REFL_RU = re.compile(r'(ся|сь)$|\bсебя\b')


def check_refl(verbs, report):
    """Ошибка: глагол, у которого учим возвратное значение (verb_facts.refl: «sich freuen» на экране), переводится возвратным
    («радоваться»); иначе — decided.refl с причиной (sich erinnern — «помнить»: sich перевода не меняет)."""
    tatoeba = (json.loads(x) for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')))
               for x in open(p, encoding='utf-8'))
    course = {w['id']: w for w in verbs if w.get('level')}
    for i, f in verb_facts(tatoeba, course).items():
        w = course[i]
        if f['refl'] and 'refl' not in w['decided'] and not any(REFL_RU.search(x) for x in ru_items(w['ru'] or '')):
            report['refl-ru'].append(f'{i} «{w["ru"]}»: учим sich {w["lemma"]}, а перевод невозвратный')


if __name__ == '__main__':
    main()
