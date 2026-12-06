"""Клетки правила (docs/app.md, «Карточка и элемент»): записи cells/<правило>.yaml и рамки — фразы курса, где клетка
стоит на месте пропуска. Какие пропуски у правила — его модуль (RULES: cells_neg — «nicht или kein», cells_case —
«Nominativ или Akkusativ», cells_adj — «Окончания прилагательных», cells_det — «ein, mein, dieser», cells_time — «am, um, im»,
cells_sondern — «aber или sondern»): gaps(фразы, слова) → (фраза, клетка, пропуск, решающее [от, до], поля рамки), share(фразы) →
доля правила на разметке, ANSWERS — допустимые ответы клеток. Здесь — общее: фраза с переводом, до MAX слов, все
существительные и глаголы привязаны к словам курса; места пропуска и решающего в тексте; порядок рамок. Работает без
data/raw: в CI и в сборке.
"""
import collections, glob, json, os, sys

import yaml

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cells_adj, cells_case, cells_det, cells_neg, cells_sondern, cells_time  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULES = {'neg': cells_neg, 'case': cells_case, 'adj': cells_adj, 'det': cells_det, 'time': cells_time, 'sondern': cells_sondern}
# доля правила на фразах курса: слабее — не правило (verify.py)
MIN_SHARE = 0.75
# фраз клетки на знакомстве; рамок у клетки — не меньше
SHOWN = 3
MAX = 10
# у токенов этих видов слова — слова курса (words/): фраза годится, только если все они привязаны
LINKED = {'NOUN', 'VERB', 'AUX'}


def records():
    """Клетки всех правил: запись + rule (имя файла); why — список вариантов, title — по умолчанию ответ."""
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'cells', '*.yaml'))):
        rule = os.path.splitext(os.path.basename(p))[0]
        for r in yaml.safe_load(open(p, encoding='utf-8')):
            why = r['why'] if isinstance(r['why'], list) else [r['why']]
            out.append({**r, 'rule': rule, 'why': why, 'title': r.get('title', r['answer'])})
    return out


def sentences():
    for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', '*', '*.jsonl'))):
        if os.path.basename(os.path.dirname(p)) in ('tatoeba', 'wikt', 'gen'):
            for line in open(p, encoding='utf-8'):
                yield json.loads(line)


def spans(de, tok):
    """Место каждого токена в тексте фразы: [(начало, длина)] или None, если токен не нашёлся."""
    out, at = [], 0
    for t in tok:
        k = de.find(t[0], at)
        if k < 0:
            return None
        out.append((k, len(t[0])))
        at = k + len(t[0])
    return out


def frames(rule, ss, words):
    """Рамки правила по клеткам: {клетка: [рамка]}, рамка — {id, gap, mark, text, words, …поля правила}; gap и mark —
    [начало, длина] в тексте фразы. Порядок — простые раньше (перевод людей, короче, частые слова): первые SHOWN — на
    знакомстве."""
    ok = [s for s in ss if s.get('tok') and s.get('ru') and sum(t[2] != 'PUNCT' for t in s['tok']) <= MAX]
    out = collections.defaultdict(list)
    for s, cell, i, (a, b), extra in RULES[rule].gaps(ok, words):
        tok = s['tok']
        ids = [t[4] for t in tok if t[4]]
        # каждое существительное и глагол фразы — слово курса: непривязанный глагол («Haltet», «bin») ученик не проходил
        if any(x not in words for x in ids) or any(t[2] in LINKED and not t[4] for t in tok):
            continue
        at = spans(s['de'], tok)
        if at is None:
            continue
        rank = (not str(s.get('ru_by', '')).startswith('tatoeba'), len(tok), max((words[x].get('freq') or 10 ** 9 for x in ids), default=0))
        # пропуск — токен целиком или его конец (cut — сколько букв токена видно: основа прилагательного)
        cut = extra.pop('cut', 0)
        out[cell].append((rank, {'id': s['id'], 'gap': [at[i][0] + cut, at[i][1] - cut], 'mark': [at[a][0], at[b][0] + at[b][1] - at[a][0]],
                                 'words': sorted(set(ids)), 'text': s['de'][at[a][0]:at[b][0] + at[b][1]], **extra}))
    m = RULES[rule]
    return {k: shown([f for _, f in sorted(v, key=lambda x: x[0])], getattr(m, 'intro', None), getattr(m, 'distinct', None)) for k, v in out.items()}


def shown(fs, intro=None, distinct=None):
    """Первыми — SHOWN рамок для знакомства, разные по distinct(рамка) (по умолчанию — решающее слово; у окончаний —
    окончание); intro(рамка) — какие правило показывает раньше (меньше — раньше; у «Nominativ или Akkusativ» — артикль с
    существительным, а не одно местоимение)."""
    head, seen = [], set()
    for f in sorted(fs, key=intro) if intro else fs:
        k = distinct(f) if distinct else f['text'].lower()
        if k not in seen:
            seen.add(k)
            head.append(f)
        if len(head) == SHOWN:
            break
    return head + [f for f in fs if f not in head]


def course():
    """Слова курса: {id: запись}."""
    out = {}
    for p in glob.glob(os.path.join(ROOT, 'words', '*', '*.yaml')):
        for w in yaml.safe_load(open(p, encoding='utf-8')) or []:
            if w.get('level'):
                out[w['id']] = w
    return out


def build():
    """Клетки с рамками: [(запись, рамки)] в порядке записей."""
    words, ss = course(), list(sentences())
    fs = {}
    for rule in RULES:
        fs.update(frames(rule, ss, words))
    return [(r, fs.get(r['id'], [])) for r in records()]


def check(errors):
    """Клетки: правило известно, источники есть в rules/sources.yaml, у каждой два источника, доля правила не меньше
    MIN_SHARE, рамок не меньше SHOWN, ответ — из ответов правила, у каждой рамки — вариант why из записи. Возвращает
    число клеток."""
    src = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    rows, ss = build(), list(sentences())
    for rule in sorted({r['rule'] for r, _ in rows}):
        if rule not in RULES:
            errors['cells'].append(f'cells/{rule}.yaml: нет модуля правила в tools/cells.py (RULES)')
            continue
        ok, n = RULES[rule].share(ss)
        if n == 0 or ok / n < MIN_SHARE:
            errors['cells'].append(f'{rule}: правило верно в {ok} из {n} фраз — меньше {MIN_SHARE:.0%}')
    for r, fs in rows:
        refs = r.get('sources', [])
        if any(x['src'] not in src for x in refs):
            errors['cells'].append(f'{r["id"]}: источника нет в rules/sources.yaml')
        if len({x['src'] for x in refs}) < 2:
            errors['cells'].append(f'{r["id"]}: источников {len({x["src"] for x in refs})}, нужно два')
        if r['rule'] in RULES and r['answer'] not in RULES[r['rule']].ANSWERS:
            errors['cells'].append(f'{r["id"]}: ответ {r["answer"]} — не из {sorted(RULES[r["rule"]].ANSWERS)}')
        if len(fs) < SHOWN:
            errors['cells'].append(f'{r["id"]}: фраз {len(fs)}, нужно {SHOWN}')
        if any(f.get('why', 0) >= len(r['why']) for f in fs):
            errors['cells'].append(f'{r["id"]}: у рамки вариант why, которого нет в записи')
    return len(rows)
