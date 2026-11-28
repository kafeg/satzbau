"""Общее для импортов слов: отбор v1, запись words/<pos>/<буква>.yaml, порядок переводов, ранги частотности."""
import gzip, json, os, subprocess

import yaml

import srcs

ROOT = srcs.ROOT


def v1(path):
    """Файл ветки v1 (content/build/*.json) → {лемма: запись}."""
    out = subprocess.run(['git', '-C', ROOT, 'show', f'v1:{path}'], capture_output=True, text=True, check=True).stdout
    return {n['w']: n for n in json.loads(out)}


def letter(lemma):
    first = lemma[0].lower().translate(str.maketrans('äöü', 'aou'))
    return first if first.isalpha() else '_'


def dump_words(records, pos):
    """words/<pos>/<буква>.yaml целиком заново: внутри буквы — по алфавиту."""
    by_letter = {}
    for r in records:
        by_letter.setdefault(letter(r['lemma']), []).append(r)
    d = os.path.join(ROOT, 'words', pos)
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        os.remove(os.path.join(d, f))
    for k, rs in sorted(by_letter.items()):
        rs.sort(key=lambda r: (r['lemma'].lower(), r['id']))
        with open(os.path.join(d, f'{k}.yaml'), 'w', encoding='utf-8') as f:
            yaml.safe_dump(rs, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=200)


def evidence_text(lines):
    return ''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in lines)


def dump_evidence(lines, name):
    os.makedirs(os.path.join(ROOT, 'evidence'), exist_ok=True)
    with open(os.path.join(ROOT, 'evidence', f'{name}.jsonl'), 'w', encoding='utf-8') as f:
        f.write(evidence_text(lines))


def ranked(cands, confirm):
    """Кандидаты без скобок, подтверждённые вторым источником — первыми."""
    xs = []
    for c in cands:
        for x in srcs.ru_items(c):
            if x not in xs:
                xs.append(x)
    ok = {srcs.norm(x) for c in confirm for x in srcs.ru_items(c)}
    return sorted(xs, key=lambda x: srcs.norm(x) not in ok)


def ranks():
    """Ранг леммы (lower) по FrequencyWords — data/work/ranks.json.gz, его пишет import_nouns.py."""
    with gzip.open(os.path.join(srcs.WORK, 'ranks.json.gz'), 'rt', encoding='utf-8') as f:
        return json.load(f)
