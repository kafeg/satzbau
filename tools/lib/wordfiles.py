"""Файлы слов: words/<часть речи>/*.yaml и выписки evidence/<часть речи>.jsonl. Единственное место конвейера, где их
читают и пишут (tools/tests/test_arch.py)."""
import glob, json, os
from typing import Any

import yaml

from srcs import ROOT

# запись слова — элемент words/<pos>/*.yaml: id, lemma, поля-факты части речи (spec.KEYS), ru, en, freq, level, decided, skip
Word = dict[str, Any]
# строка выписки — evidence/<pos>.jsonl: lemma, rank, corpus…; по источнику (dewikt, enwikt…) — список его записей (lexicon.Extract)
Evidence = dict[str, Any]


def load(pos: str = '*') -> list[Word]:
    """Записи части речи (pos — имя папки, '*' — все) в порядке файлов."""
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'words', pos, '*.yaml'))):
        out += yaml.safe_load(open(p, encoding='utf-8')) or []
    return out


def course(pos: str = '*') -> list[Word]:
    """Слова курса: level задан."""
    return [w for w in load(pos) if w.get('level')]


def letter(lemma):
    first = lemma[0].lower().translate(str.maketrans('äöü', 'aou'))
    return first if first.isalpha() else '_'


def dump(records, name):
    """words/<name>/<буква>.yaml целиком заново: внутри буквы — по алфавиту."""
    by_letter = {}
    for r in records:
        by_letter.setdefault(letter(r['lemma']), []).append(r)
    d = os.path.join(ROOT, 'words', name)
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        os.remove(os.path.join(d, f))
    for k, rs in sorted(by_letter.items()):
        rs.sort(key=lambda r: (r['lemma'].lower(), r['id']))
        with open(os.path.join(d, f'{k}.yaml'), 'w', encoding='utf-8') as f:
            yaml.safe_dump(rs, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=200)


def evidence(name: str) -> dict[str, Evidence]:
    path = os.path.join(ROOT, 'evidence', f'{name}.jsonl')
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        return {e['lemma']: e for e in map(json.loads, f)}


def evidence_text(lines):
    return ''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in lines)


def dump_evidence(lines, name):
    os.makedirs(os.path.join(ROOT, 'evidence'), exist_ok=True)
    with open(os.path.join(ROOT, 'evidence', f'{name}.jsonl'), 'w', encoding='utf-8') as f:
        f.write(evidence_text(lines))
