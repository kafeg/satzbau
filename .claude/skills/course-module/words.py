"""Слова-кандидаты в примеры теории: есть ли лемма в курсе, IPA из выписки, перевод и уровень из базы.

  .venv/bin/python -I .claude/skills/course-module/words.py Hund Land Tag   (нужна база: npm run data)
"""
import json, os, sqlite3, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))


def main(lemmas):
    ipa = {}
    with open(os.path.join(ROOT, 'evidence', 'ipa.jsonl'), encoding='utf-8') as f:
        for line in f:
            r = json.loads(line)
            ipa[r['lemma']] = (r.get('dewikt') or r.get('enwikt') or ['—'])[0]
    db = sqlite3.connect(os.path.join(ROOT, 'build', 'satzbau.sqlite'))
    course = {}
    for lemma, ru, level in db.execute('SELECT lemma, ru, level FROM words WHERE level IS NOT NULL'):
        course.setdefault(lemma, (ru, level))
    for w in lemmas:
        ru, level = course.get(w, ('нет в курсе', ''))
        print(f'{w:16} {ipa.get(w, "—"):24} {level:3} {ru}')


if __name__ == '__main__':
    main(sys.argv[1:])
