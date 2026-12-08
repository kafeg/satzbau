"""Алфавит (docs/ex-alphabet.md): записи letters/letters.yaml и слова курса, где звук записи на месте.

Слово подходит записи, если буквы стоят на нужном месте (graph, at, not, before — следующая буква) и у обоих источников IPA
(evidence/ipa.jsonl, `dewikt` и `enwikt`) хоть одна транскрипция даёт звук записи (match). Доля — у скольких слов
курса с буквами на месте и с IPA в обоих источниках звук совпал. Работает без data/raw: в CI и в сборке.
"""
import json, os, re

import yaml

import wordfiles
from srcs import MIN_SHARE, ROOT

# слов записи: первые три — в знакомстве, все — в вопросе «какие буквы?»
WORDS = 8
LEVELS = ['A1', 'A2', 'B1']


def records():
    return yaml.safe_load(open(os.path.join(ROOT, 'letters', 'letters.yaml'), encoding='utf-8'))


def sources():
    return yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))


def norm(ipa):
    """Транскрипция без скобок, гортанной смычки, придыхания и дуг; ударение и слог — граница «|»: звук на стыке
    частей слова (Gutschein [ˈɡuːtˌʃaɪ̯n]) — не сочетание (tsch [t͡ʃ] в Deutschland). «[ˈʔaːbn̩t]» → «aːbn̩t»."""
    s = ipa.strip().strip('[]/ ')
    s = re.sub('[ʔʰˑ\u0361\u035c\u032f]', '', s)
    s = re.sub('[ˈˌ.‿]+', '|', s).strip('|')
    return s.replace('r', 'ʁ').replace('ʀ', 'ʁ').replace('χ', 'x').replace('g', 'ɡ')


def transcriptions():
    """{лемма: {словарь: [IPA как в словаре]}} — выписка evidence/ipa.jsonl."""
    out = {}
    for line in open(os.path.join(ROOT, 'evidence', 'ipa.jsonl'), encoding='utf-8'):
        r = json.loads(line)
        out[r.pop('lemma')] = r
    return out


def shown(t):
    """Транскрипция для показа: первая `dewikt`, иначе `enwikt`; нет — None."""
    return (t.get('dewikt') or t.get('enwikt') or [None])[0]


def tokens(de):
    """Слова фразы, как искать в выписке: первое — и со строчной (Wie → wie), потом как написано."""
    ws = re.findall(r'[A-Za-zÄÖÜäöüß]+', de)
    return [[w[0].lower() + w[1:], w] if i == 0 else [w] for i, w in enumerate(ws)]


def spoken(de, ts):
    """IPA фразы по словам: «Wie geht es dir?» → [viː ɡeːt ɛs diːɐ̯]; слова нет в выписке — None."""
    out = []
    for alts in tokens(de):
        x = next((shown(ts[a]) for a in alts if a in ts and shown(ts[a])), None)
        if not x:
            return None
        out.append(x.strip('[]/ '))
    return f'[{" ".join(out)}]'


def ipa():
    return {k: {d: [norm(x) for x in v] for d, v in r.items()} for k, r in transcriptions().items()}


def course():
    for w in wordfiles.course():
        if re.fullmatch(r'[A-Za-zÄÖÜäöüß]+', w['lemma']):
            yield w


def spot(rec, lemma):
    """Где в слове буквы записи: номер первой буквы или None."""
    low, g = lemma.lower(), rec['graph']
    starts = [0] if rec['at'] == 'start' else [len(low) - len(g)] if rec['at'] == 'end' else range(len(low))
    for i in starts:
        if i < 0 or low[i:i + len(g)] != g:
            continue
        if rec.get('before') and (i + len(g) >= len(low) or low[i + len(g)] not in rec['before']):
            continue
        # буквы — часть другого сочетания (ch в sch, ä в äu): не это место
        if any(low[j:j + len(n)] == n for n in rec.get('not', []) for j in range(max(0, i - len(n) + len(g)), i + 1)
               if j <= i and i + len(g) <= j + len(n)):
            continue
        return i
    return None


def sounds(rec, ps, i, lemma):
    """Звук записи в транскрипции: буквы в начале слова — в начале IPA, в конце — в конце, иначе — где угодно."""
    start, end = i == 0, i + len(rec['graph']) == len(lemma)
    return any(p.startswith(m) if start else p.endswith(m) if end else m in p for p in ps for m in rec['match'])


def gender(w):
    if 'gender' not in w:
        return None
    return 'pl' if w.get('number') == 'pl' else (w['gender'] or ['pl'])[0]


def build():
    """Записи с посчитанной долей и словами: [(запись, n, ok, слова)]; слово — {id, de, g, ru, at, len}."""
    ps, ws = ipa(), list(course())
    out = []
    for rec in records():
        if 'sound' not in rec:
            out.append((rec, 0, 0, []))
            continue
        n, good = 0, []
        for w in ws:
            i = spot(rec, w['lemma'])
            p = ps.get(w['lemma'], {})
            if i is None or not p.get('dewikt') or not p.get('enwikt'):
                continue
            n += 1
            if sounds(rec, p['dewikt'], i, w['lemma']) and sounds(rec, p['enwikt'], i, w['lemma']):
                good.append((w, i))
        seen, picked = set(), []
        rank = lambda x: (LEVELS.index(x[0]['level']), 'gender' not in x[0], x[0].get('freq') or 10 ** 9)
        for w, i in sorted(good, key=rank):
            if w['lemma'].lower() in seen or not w.get('ru'):
                continue
            seen.add(w['lemma'].lower())
            picked.append({'id': w['id'], 'de': w['lemma'], 'g': gender(w), 'ru': w['ru'].split(',')[0].strip(),
                           'at': i, 'len': len(rec['graph'])})
            if len(picked) == WORDS:
                break
        out.append((rec, n, len(good), picked))
    return out


def check(errors):
    """Записи алфавита: источник или decided у названия и звука, доля звука не меньше MIN_SHARE, три слова на звук,
    варианты ответа — другие буквы. Возвращает число записей."""
    rows = build()
    src, glyphs = sources(), {r.get('glyph') for r, *_ in rows}
    ids = [r['id'] for r, *_ in rows]
    for i in {i for i in ids if ids.count(i) > 1}:
        errors['letters'].append(f'{i}: id повторяется')
    for r, n, ok, ws in rows:
        refs = r.get('sources', [])
        if any(x['src'] not in src for x in refs):
            errors['letters'].append(f'{r["id"]}: источника нет в rules/sources.yaml')
        if r.get('glyph') and not any(x['src'] == 'en-wp-orth' for x in refs):
            errors['letters'].append(f'{r["id"]}: у названия нет источника')
        if r.get('sound') and not any(x['src'] == 'ru-wp-translit' for x in refs) and 'sound' not in r.get('decided', {}):
            errors['letters'].append(f'{r["id"]}: у звука нет источника и decided')
        if not r.get('glyph') and not r.get('sound'):
            errors['letters'].append(f'{r["id"]}: нет ни названия, ни звука')
        if r.get('sound'):
            if n == 0 or ok / n < MIN_SHARE:
                errors['letters'].append(f'{r["id"]}: звук верен у {ok} из {n} слов курса — меньше {MIN_SHARE:.0%}')
            if len(ws) < 3:
                errors['letters'].append(f'{r["id"]}: слов со звуком {len(ws)}, нужно 3')
            if len(r['near']) != 3 or r['graph'] in r['near']:
                errors['letters'].append(f'{r["id"]}: near — три других сочетания')
        if r.get('glyph') and (len(r.get('like', [])) != 3 or r['glyph'] in r['like'] or not set(r['like']) <= glyphs):
            errors['letters'].append(f'{r["id"]}: like — три других буквы алфавита')
    return len(rows)
