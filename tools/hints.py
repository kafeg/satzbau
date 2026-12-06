"""Подсказка правила для поля слова (docs/rules.md). Общая для verify.py и build.py.

Правило утверждает значение поля слова (`then: {gender: f}`) при условии (`when`). Подсказка для
поля — самое надёжное из подходящих правил, которое даёт значение слова (доля на всём словаре);
если ни одно не даёт — исключение из самого надёжного. Поля — род, тип множественного и окончание
Präsens по лицу (`pres:2s`: имя подсказки — поле и лицо); новое поле (вспомогательный глагол) — строка
в FIELDS и функция в TRUTH.
"""
import glob, json, os, re

import yaml

from srcs import IMP, PERSONS, ROOT
from checks.verbs import verb_class

ARTICLE = {'m': 'der', 'f': 'die', 'n': 'das'}
# тип множественного, как в src/core/exercises/plural.ts: окончание и умлаут основы
PLURAL = ('-e', '¨-e', '-er', '¨-er', '-(e)n', '-s', '—', '¨')
UML = {'a': 'ä', 'o': 'ö', 'u': 'ü', 'A': 'Ä', 'O': 'Ö', 'U': 'Ü'}


def _ending(stem, form):
    if not form.startswith(stem):
        return None
    t = form[len(stem):]
    if t == '':
        return '—'
    if t == 'e' or (t == 'se' and stem.endswith('s')):
        return '-e'
    if t == 'er':
        return '-er'
    if t in ('n', 'en') or (t == 'nen' and stem.endswith('in')):
        return '-(e)n'
    if t == 's':
        return '-s'
    return None


def plural_type(lemma, form):
    """Тип пары «лемма → форма множественного» или None, если форма вне типов (Museum → Museen)."""
    e = _ending(lemma, form)
    if e:
        return e
    for i, c in enumerate(lemma):
        # au → äu, а u в eu и äu не умлаутируется — как canUmlaut в src/core/exercises/plural.ts
        if c not in UML or (c == 'u' and i > 0 and lemma[i - 1].lower() in 'aeä'):
            continue
        e = _ending(lemma[:i] + UML[c] + lemma[i + 1:], form)
        if e in ('-e', '-er', '—'):
            return {'-e': '¨-e', '-er': '¨-er', '—': '¨'}[e]
    return None


def _plural(w):
    if not w.get('plural') or 'plural' in (w.get('skip') or {}):
        return None
    return plural_type(w['lemma'], w['plural'][0])


# окончание Präsens: правило по лицу (when: {person: 2s}) утверждает, чем кончается основная форма
PERSON_TEXT = dict(zip(PERSONS, ('ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie/Sie')))
ENDINGS = ('-e', '-st', '-t', '-en')


def _pres(p):
    """Основная форма лица без приставки (fährst, stehst); у неправильного глагола (sein, kann) — None:
    его формы учат наизусть, правило окончаний к нему не прикладывают."""
    def get(w):
        pres = w.get('pres')
        if not pres or not pres[PERSONS.index(p)] or 'irregular' in verb_class(w['lemma'], pres, w['past'][2], w['pp']):
            return None
        return pres[PERSONS.index(p)][0].split()[0]
    return get


# Imperativ по лицу: правило — отношение к основным формам Präsens (imp-du: du без -st), значение слова — основная форма
# Imperativ лица и формы Präsens, с которыми её сравнивают; без формы лица или нужных форм Präsens — None
IMP_CLAIMS = ('-st', 'umlaut', 'pres', 'inf')
DE_UML = {'ä': 'a', 'ö': 'o', 'ü': 'u'}


def _imp(p):
    def get(w):
        imp, pres = w.get('imp'), w.get('pres')
        if not imp or not imp[IMP.index(p)] or not pres or not all(pres[i] for i in (0, 1, 2, 4, 5)):
            return None
        return {'imp': imp[IMP.index(p)][0], 'pres': [x[0] if x else '' for x in pres]}
    return get


def _first(x):
    return x.split(' ')[0]


# окончание Präteritum по лицу: к форме er (war, hatte) — ich без окончания, du -st, wir и sie -en, ihr -t; значение
# слова — основные формы er и лица без приставки; у безличного (es hagelte) лиц нет — None
PAST_CLAIMS = ('—', '-st', '-en', '-t')


def _past(p):
    def get(w):
        past = w.get('past')
        if not past or not past[2] or not past[PERSONS.index(p)]:
            return None
        return {'er': _first(past[2][0]), 'f': _first(past[PERSONS.index(p)][0])}
    return get


def past_holds(claim, v):
    """Верно ли правило Präteritum для значения слова v (_past): вставное e (fandest, fandet) и -n после -e (hatten) —
    то же окончание."""
    er, f = v['er'], v['f']
    if claim == '—':
        return f == er
    if claim == '-en':
        return f == er + ('n' if er.endswith('e') else 'en')
    return f in (er + claim[1:], er + 'e' + claim[1:])


def du_stem(pres):
    """Основа Imperativ du из форм Präsens: du без -st; где du = er (основа на s, ß, z, x: liest), — без -t;
    arbeitest (er arbeitet) → arbeit."""
    d, er = _first(pres[1]), _first(pres[2])
    return d[:-1] if d == er else d[:-3] if d.endswith('est') and er.endswith('et') else d[:-2]


def plain(stem, ich):
    """Основа без умлаута, которого нет у ich на том же месте: fähr (ich fahre) → fahr; über- не трогает."""
    return ''.join(ich[i] if DE_UML.get(c) == ich[i:i + 1] else c for i, c in enumerate(stem))


def umlauted(pres):
    """У du Präsens умлаут, которого нет у ich: fährst, läufst, stößt."""
    s = du_stem(pres)
    return plain(s, _first(pres[0])) != s


def du_forms(stem):
    """Imperativ du по основе: без и с -e; у -el, -er e основы может выпасть (sammle)."""
    out = {stem, stem + 'e'}
    if stem.endswith(('el', 'er')):
        out.add(stem[:-2] + stem[-1] + 'e')
    return out


def imp_holds(claim, v):
    """Верно ли правило Imperativ для значения слова v (_imp)."""
    pres, f = v['pres'], v['imp']
    if claim == '-st':
        return _first(f) in du_forms(du_stem(pres))
    if claim == 'umlaut':
        return _first(f) in du_forms(plain(du_stem(pres), _first(pres[0])))
    if claim == 'pres':
        return f == pres[4]
    head, *rest = pres[5].split(' ')
    return f == ' '.join([head, 'Sie', *rest])


# Perfekt (docs/ex-perf.md): три подсказки — aux (haben), pp (слабый или сильный: от Präteritum) и ge (неотделяемая
# приставка и -ieren — без ge, отделяемая — перед ge); значение — основные формы глагола. Модальные — нет (Ersatzinfinitiv)
PERF = ('aux', 'pp', 'ge')
PERF_CLAIMS = ('haben', 'ge-er', '-en', 'no-ge', 'prt-ge')
# when: class (у pp) и prefix (у ge)
PERF_WHEN = {'class': ('weak', 'strong'), 'prefix': ('insep', 'sep')}
INSEP = ('be', 'emp', 'ent', 'er', 'ge', 'miss', 'ver', 'zer')
# бывают отделяемыми и неотделяемыми: неотделяемые — у записи без sep (umarmen, übersetzen «переводить»)
BOTH = ('durch', 'hinter', 'über', 'um', 'unter', 'voll', 'wider', 'wieder')
VOWEL = re.compile('[aeiouäöüy]')


def _stem(lemma):
    return lemma[:-2] if lemma.endswith('en') else lemma[:-1]


def insep(body, sep):
    """Неотделяемая приставка: be-, ver-… и после неё основа с гласной (bellen, beten, erben — не приставка; ei, eu —
    дифтонг: beißen); durch-, über-, um-… — у глагола без отделяемой приставки."""
    for p in INSEP:
        r = body[len(p):]
        if body.startswith(p) and VOWEL.search(_stem(r)) and not (p[-1] == 'e' and r[:1] in 'iu'):
            return True
    return not sep and body.startswith(BOTH)


def ieren(body):
    """-ieren — суффикс, если до него есть гласная (studieren, fotografieren; frieren, zieren — нет)."""
    return body.endswith('ieren') and bool(VOWEL.search(body[:-5]))


def _perf(part):
    def get(w):
        pres, pp, aux = w.get('pres'), w.get('pp') or [], w.get('aux') or []
        past = (w.get('past') or [[]] * 3)[2]
        pp = [x for x in pp if x != w['lemma']]
        if not pres or not pres[2] or not pp or not aux or (pres[0] and _first(pres[0][0]) == _first(pres[2][0])):
            return None
        er = pres[2][0].split(' ')
        prt = ''.join(er[1:])
        body = w['lemma'][len(prt):] if prt and w['lemma'].startswith(prt) else w['lemma']
        return {'part': part, 'aux': aux[0], 'pp': pp[0], 'er': er[0], 'prt': prt, 'body': body,
                'past': _first(past[0]) if past else '', 'noge': insep(body, bool(prt)) or ieren(body)}
    return get


def perf_class(v):
    """Класс для правила Partizip II — по Präteritum: основа + te (слабый) или без -te (сильный); смешанный — None."""
    p, s = v['past'], _stem(v['body'])
    if not p:
        return None
    return 'weak' if p in (s + 'te', s + 'ete') else None if p.endswith('te') else 'strong'


def perf_prefix(v, kind):
    """Правило ge касается глагола: insep — неотделяемая приставка или -ieren (и anerkennen, aussortieren: после
    отделяемой), sep — отделяемая приставка перед основой без них (aufstehen)."""
    return bool(v['prt']) and not v['noge'] if kind == 'sep' else v['noge']


def perf_holds(claim, v):
    """Верно ли правило Perfekt для значения глагола v (_perf)."""
    if claim == 'haben':
        return v['aux'] == 'haben'
    if claim == 'ge-er':
        return v['pp'] == v['prt'] + 'ge' + v['er']
    if claim == '-en':
        return v['pp'].endswith('en')
    rest = v['pp'][len(v['prt']):] if v['pp'].startswith(v['prt']) else None
    if rest is None:
        return False
    if claim == 'no-ge':
        return not rest.startswith('ge') or v['body'].startswith('ge')
    return rest.startswith('ge')


# поле → значения, которые правило может утверждать; head — «как у последней части сложного слова»
FIELDS = {'gender': {'m', 'f', 'n', 'head'}, 'plural': {*PLURAL, 'head'}, 'pres': set(ENDINGS), 'imp': set(IMP_CLAIMS),
          'perf': set(PERF_CLAIMS), 'past': set(PAST_CLAIMS)}
# имя подсказки → значение у слова (то, что учим); у множественного — тип первой формы, у Präsens — форма лица
TRUTH = {'gender': lambda w: (w.get('gender') or [None])[0], 'plural': _plural,
         **{f'pres:{p}': _pres(p) for p in PERSONS}, **{f'imp:{p}': _imp(p) for p in IMP}, **{f'perf:{p}': _perf(p) for p in PERF},
         **{f'past:{p}': _past(p) for p in PERSONS if p != '3s'}}
# подсказки слова: у Präsens по одной на лицо
NAMES = tuple(TRUTH)
HEAD_TEXT = {'gender': 'род последней части', 'plural': 'множественное как у последней части'}


def base(name):
    """Поле подсказки: pres:2s → pres."""
    return name.split(':')[0]


def holds(name, claim, value):
    """Верно ли правило для слова: окончание — форма им кончается (liest → -t), Imperativ — imp_holds, остальное — равенство."""
    if base(name) == 'imp':
        return imp_holds(claim, value)
    if base(name) == 'perf':
        return perf_holds(claim, value)
    if base(name) == 'past':
        return past_holds(claim, value)
    return value.endswith(claim[1:]) if base(name) == 'pres' else value == claim


def rule_list():
    """Правила-подсказки rules/*.yaml; правило без then — не подсказка (past-spoken: какие глаголы спрашиваем, tools/past.py)."""
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'rules', '*.yaml'))):
        if not p.endswith('sources.yaml'):
            out += [r for r in yaml.safe_load(open(p, encoding='utf-8')) if 'then' in r]
    return out


def load():
    rules = rule_list()
    stats = {x['id']: x for x in map(json.loads, open(os.path.join(ROOT, 'evidence', 'rules.jsonl'), encoding='utf-8'))}
    heads = {x['lemma']: x for x in map(json.loads, open(os.path.join(ROOT, 'evidence', 'heads.jsonl'), encoding='utf-8'))}
    sources = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    return rules, stats, heads, sources


def field(rule):
    (f, v), = rule['then'].items()
    return f, v


def share(stats, rid):
    s = stats[rid]
    return s['ok'] / s['n'] if s['n'] else 0


# уточнения к suffix (docs/rules.md): plural — форма мн. ч. кончается так (-in → -innen: Lehrerin, а не Bein), not — эти
# окончания не в счёт (-e, но не -ee: Kaffee)
SUFFIX_WHEN = {'plural', 'not'}


def applies(rule, word, name=None):
    """word — lemma, gender и plural. Условие gender (род слова из списка) — само или добавка к suffix или list;
    person — правило о лице подсказки name (pres:2s); past — окончание Präteritum лица (past:2s); imp — Imperativ лица (imp:du), umlaut — у du Präsens умлаут, которого нет у ich."""
    w, lemma = rule['when'], word['lemma']
    if 'perf' in w:
        v = TRUTH[name](word) if name is not None and name == f'perf:{w["perf"]}' else None
        if v is None:
            return False
        # слабый — «ge + форма er» — только у глагола с ge: без ge (besuchen) — правило ge
        cls = 'class' not in w or perf_class(v) == w['class'] and not (w['class'] == 'weak' and v['noge'])
        return cls and ('prefix' not in w or perf_prefix(v, w['prefix']))
    if 'past' in w:
        return name is not None and name == f'past:{w["past"]}' and TRUTH[name](word) is not None
    if 'imp' in w:
        v = TRUTH.get(name, lambda _: None)(word) if name is not None and name == f'imp:{w["imp"]}' else None
        return v is not None and (not w.get('umlaut') or umlauted(v['pres']))
    if 'person' in w:
        return name == f'pres:{w["person"]}' and stem_ends(lemma, w.get('stem'))
    if 'gender' in w and TRUTH['gender'](word) not in w['gender']:
        return False
    if 'suffix' in w:
        low = lemma.lower()
        return (low.endswith(w['suffix']) and len(lemma) > len(w['suffix']) + 1 and not low.endswith(tuple(w.get('not', ())))
                and ('plural' not in w or any(x.endswith(w['plural']) for x in word.get('plural', []))))
    if 'list' in w:
        return lemma in w['list']
    return 'gender' in w and 'head' not in w


def stem_ends(lemma, letters):
    """Основа глагола (инфинитив без -en, -n) кончается одной из букв; без условия — верно: heißen → heiß."""
    if not letters:
        return True
    stem = lemma[:-2] if lemma.endswith('en') else lemma[:-1]
    return stem.endswith(tuple(letters))


def head_of(lemma, name, value, heads):
    """Последняя часть сложного слова, у которой значение поля совпадает со значением слова; иначе None."""
    h = heads.get(lemma)
    if not h:
        return None
    for src in ('dewikt', 'enwikt'):
        part = h[src]
        if part and value in h.get(name, {}).get(part, []):
            return part
    return None


def text(rule):
    f, v = field(rule)
    w = rule['when']
    if f in ('imp', 'perf', 'past'):
        return rule['title']
    if v == 'head':
        return HEAD_TEXT[f]
    shown = ARTICLE[v] if f == 'gender' else v
    cond = f'-{w["suffix"]}' if 'suffix' in w else PERSON_TEXT[w['person']] if 'person' in w else rule.get('title', '')
    if 'stem' in w:
        cond = f'основа на {", ".join(w["stem"])}: {cond}'
    if 'gender' in w:
        art = ', '.join(ARTICLE[g] for g in w['gender'])
        cond = f'{cond} ({art})' if cond else art
    return f'{cond} → {shown}'


# подсказкой — только правило, верное у трёх слов из четырёх и чаще: более слабое ничего не объясняет, а с
# «исключением» почти у каждого слова учит неверному ожиданию. В данных и в доле слабые правила остаются.
MIN_SHARE = 0.75


def hint(word, name, rules, stats, heads):
    """{rule, ok, head} или None. word — запись слова (lemma, поля, compound — у слова без своей статьи
    в словарях: его род и формы и так взяты от последней части)."""
    value = TRUTH[name](word)
    if value is None:
        return None
    cands = []
    for r in rules:
        f, claim = field(r)
        if f != base(name) or share(stats, r['id']) < MIN_SHARE:
            continue
        if 'head' in r['when']:
            part = word.get('compound') or head_of(word['lemma'], name, value, heads)
            if part:
                cands.append((share(stats, r['id']), r, True, part))
        elif applies(r, word, name):
            cands.append((share(stats, r['id']), r, holds(name, claim, value), None))
    if not cands:
        return None
    ok = [c for c in cands if c[2]]
    s, r, good, part = max(ok or cands, key=lambda c: c[0])
    return {'rule': r['id'], 'ok': good, 'head': part}
