#!/usr/bin/env python3
"""Отчёт о переводах-ответах «Слов» (docs/ex-words.md, «Данные»): перевод из LLM и первый перевод, общий у нескольких
слов курса (письмом засчитывается любое из них, экран показывает, какое ждали). Ничего не меняет: правки — в words/ с источником, совпадение оставить — decided.ru_same с причиной.

  python3 -I tools/ru_report.py       одна строка: сколько
  python3 -I tools/ru_report.py -v    списком
"""
import collections, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from checks.words import load_words  # noqa: E402

# первый перевод — как на кнопке «Слов» (core/exercises/words.ts, first): до первой запятой или точки с запятой
first = lambda w: re.split(r'[,;]', w['ru'])[0].strip().lower()  # noqa: E731


def course():
    return [dict(w, pos=pos) for pos in ('nouns', 'verbs') for w in load_words(pos)
            if w.get('level') and (w.get('ru') or '').strip() and 'words' not in w.get('skip', {})]


def main(full):
    ws = course()
    llm = [w for w in ws if str(w['decided'].get('ru', '')).startswith('llm:')]
    groups = collections.defaultdict(list)
    for w in ws:
        groups[first(w)].append(w)
    twins = {f: g for f, g in groups.items() if len(g) > 1 and not all('ru_same' in w['decided'] for w in g)}
    print(f'переводы «Слов» (tools/ru_report.py -v): слов курса с переводом: {len(ws)}; перевод из LLM: {len(llm)}; первый перевод у нескольких слов: '
          f'{len(twins)} групп, {sum(map(len, twins.values()))} слов')
    if not full:
        return
    print('\n## перевод из LLM')
    for w in sorted(llm, key=lambda w: (w['level'], w['id'])):
        print(f"{w['level']} {w['id']}: {w['ru']}  | en: {w.get('en')}")
    print('\n## первый перевод у нескольких слов')
    for f, g in sorted(twins.items(), key=lambda x: (min(w['level'] for w in x[1]), x[0])):
        print(f'«{f}»: ' + '; '.join(f"{w['id']} {w['level']} ({w['ru']})" for w in g))


if __name__ == '__main__':
    main('-v' in sys.argv)
