"""Общий конвейер импорта слов любой части речи: words/<pos>/*.yaml и evidence/<pos>.jsonl из data/raw.

Правда — words/: их правят руками. Импорт сливает: выписки пересобирает целиком, записи с новым id
дописывает, а записи, которые уже есть в words/, оставляет как есть — решения `decided` не теряются.
Часть речи объявляет своё (`Pos` ниже): список лемм, какие записи словарей её, как извлечь формы
из записи каждого источника (сами извлечения — в srcs.py: noun_forms, verb_forms…), какие записи
других источников описывают то же значение, поля записи, колонки базы и модуль проверки. Всё остальное —
таблица форм и ранги, проходы по источникам, голоса, выбор записи и перевода, запись слов и выписок — одно.
Список частей речи — PARTS, одно место для импорта, проверки (verify.py), базы (build.py) и фраз.
"""
import collections, gzip, importlib, json, os, subprocess, sys
from typing import Any

import yaml

import srcs
from checks import words as wordcheck
from checks.words import Evidence, Word

# части речи: модуль импорта, в нём POS — объявление части речи
PARTS = ('import_nouns', 'import_verbs', 'import_adjs', 'import_conjs', 'import_questions', 'import_formulas')


def parts():
    return [importlib.import_module(m).POS for m in PARTS]

ROOT = srcs.ROOT
WORD_POS = {'noun', 'verb', 'adj', 'adv', 'pron', 'det', 'article', 'num', 'prep', 'conj', 'intj', 'particle'}
SKIP_TAGS = {'auxiliary', 'table-tags', 'inflection-template', 'class', 'obsolete', 'archaic', 'abbreviation'}
WIKT = {'dewikt': 'dewikt.jsonl.gz', 'enwikt': 'kaikki-de.jsonl', 'ruwikt': 'kaikki-ru-de.jsonl'}
# запись источника о лемме (Pos.facts): поля-формы части речи, ru, en, de_gloss, marks… — элемент списка источника в Evidence
Extract = dict[str, Any]


class Pos:
    """Что объявляет часть речи. Значения по умолчанию — общие."""
    key = ''              # префикс id: n, v
    name = ''             # words/<name>/, evidence/<name>.jsonl
    wikt = ''             # часть речи в дампах Викисловарей
    wikts = ()            # части речи таблицы форм, чьи формы — эти слова (разметка фраз); пусто — (wikt,)
    db = ''               # колонка pos базы и Word['pos'] приложения; пусто — wikt
    linked = True         # токены фраз привязаны к записи; нет — пример ищется по словам подряд (оборот: guten Tag)
    upos = ()             # части речи разметки фраз (UD), чьи токены привязываются к этим словам
    check = None          # модуль проверки (checks/<name>.py): KEYS, VOICES, shape, values, empty, order, own, seen
    columns = {}          # колонки базы words: поле → 'json' | 'text' | 'bool' (tools/build.py)
    defaults = {}         # значение колонки, если поля в записи нет (number: sg)
    sources = ('enwikt', 'ruwikt')   # голоса вне dewikt, в порядке выписки
    keep = ()             # поля-формы: запись другого источника берём, если в ней есть хоть одно (или перевод)
    glosses_skip_form_of = False     # глоссы без значений-ссылок «форма слова …»
    ruwikt_senses = 3     # сколько значений ruwikt идёт в перевод; None — все
    partial_ru = False    # перевод отбора — подтверждёнными словами по одному, с уточнением в скобках
    en_by_ru = False      # en — из того значения dewikt, чей ru выбран
    ru_labels = False     # снять пометы ruwikt («разг.», «sich ~») у переводов в выписке
    dewikt_keys = None    # поля записи dewikt в выписке; None — все
    taught_first_word = False        # запись отбора — по первому слову его перевода («снимать деньги» → снимать)
    counted = ()          # клетки, у которых счёт в корпусе нужен всегда, с леммой (мн. ч. в речи — checks/nouns.rare_plural)

    def dump_pos(self):
        return self.wikts or (self.wikt,)

    def db_pos(self):
        return self.db or self.wikt

    def takes(self, upos, morph):
        """Токен фразы — этой части речи: по UPOS, у кого нужно — и по морфологии."""
        return upos in self.upos

    def seed(self):
        """лемма → {lv, ru, …}: список лемм и решения отбора."""
        raise NotImplementedError

    def wanted(self, lemmas):
        return lemmas

    def form_names(self, lemmas):
        """Леммы, чьи записи-имена собственные dewikt идут в общую таблицу форм (у существительного — страны)."""
        return set()

    def entry(self, r, wanted):
        """Часть речи записи dewikt, если запись — наша; иначе None."""
        return self.wikt if r.get('pos') == self.wikt and r['word'] in wanted and not is_form_of(r) else None

    def other(self, r, wanted):
        return r.get('pos') == self.wikt and r['word'] in wanted and not is_form_of(r)

    def facts(self, r, kind) -> tuple[Extract, dict[str, Any]]:
        """(формы записи источника kind, хвост после переводов) — словари полей."""
        raise NotImplementedError

    def prefer(self, es):
        return es

    def extra(self, lemmas):
        """Источники вне Викисловаря: {источник: {лемма: [формы]}}."""
        return {}

    def fallback(self, lemma, info, dew, other):
        """Леммы нет в dewikt: (записи, {источник: записи}, поля выписки) или None — лемма пропадает. Поле выписки
        head или from — откуда взяты записи dewikt (основное слово, форма другого глагола)."""
        return None

    def match(self, e, cands, line):
        """Записи другого источника о том же значении, что запись dewikt e."""
        return cands

    def freedict_votes(self, line):
        """FreeDict подтверждает перевод отбора (значений у него нет — только список слов леммы)."""
        return True

    def taught_score(self, e, info, ruwikt):
        """Насколько запись e — та, что имел в виду отбор (больше — лучше): совпадение перевода отбора
        с переводами записи."""
        items = srcs.ru_items(info.get('ru') or '')
        mine = {srcs.norm(x.split()[0] if self.taught_first_word else x) for x in items}
        # «справляться / справиться» — пара видов: оба слова
        return (len(mine & {srcs.norm(y) for v in e['ru'].values() for x in v for y in x.split(' / ')}),)

    def head(self, line):
        """Поля записи между lemma и sense (у существительного — compound)."""
        return {}

    def marks(self, r, e):
        """Пометы форм записи dewikt r с извлечёнными формами e: {форма: причина} (srcs.dewikt_marks)."""
        return {}

    def fields(self, rid, e: Extract, lemma, line: Evidence, ctx) -> dict[str, Any]:
        """Поля-факты записи в порядке схемы."""
        raise NotImplementedError

    def skips(self, w, line) -> dict[str, str]:
        """Выводы сборки к skip слова курса по его выписке: упражнение → причина (у существительного — мн. ч. в речи
        почти нет). В words/ не пишутся."""
        return {}


class Bare(Pos):
    """Слово без форм (прилагательное, союз, вопросительное слово, оборот): лемма, перевод, частотность и уровень. Список —
    tools/<name>_seed.yaml, в его шапке — правило полноты."""
    dewikt_keys = ('ru', 'en', 'de_gloss')

    def seed(self):
        return {w: {'w': w, 'lv': lv, 'ru': ru} for lv, ws in seed_yaml(f'{self.name}_seed.yaml').items() for w, ru in ws.items()}

    def facts(self, r, kind):
        return {}, {}

    def fields(self, rid, e, lemma, line, ctx):
        return {}


def is_form_of(r):
    ss = r.get('senses') or []
    return 'form-of' in (r.get('tags') or []) or bool(ss) and all('form-of' in (s.get('tags') or []) for s in ss)


def v1(path):
    """Файл ветки v1 (content/build/*.json) → {лемма: запись}."""
    out = subprocess.run(['git', '-C', ROOT, 'show', f'v1:{path}'], capture_output=True, text=True, check=True).stdout
    return {n['w']: n for n in json.loads(out)}


def seed_yaml(name):
    """tools/<name>: {уровень: {лемма: подсказка перевода}} — список сверх v1."""
    return yaml.safe_load(open(os.path.join(ROOT, 'tools', name), encoding='utf-8'))


# ——— источники ———

def translations(r):
    """Переводы dewikt по номеру значения: {ru: {номер: [слова]}, en: {…}}."""
    tr = collections.defaultdict(lambda: collections.defaultdict(list))
    for t in r.get('translations', []):
        if t.get('lang_code') in ('ru', 'en') and t.get('word'):
            lst = tr[t['lang_code']][t.get('sense_index') or '?']
            for x in srcs.ru_items(t['word']) if t['lang_code'] == 'ru' else [t['word'].strip()]:
                if x not in lst:
                    lst.append(x)
    return {k: dict(tr[k]) for k in ('ru', 'en')}


def glosses(r, n=3, skip_form_of=False):
    return [g for s in (r.get('senses') or [])[:n] for g in (s.get('glosses') or [])[:1]
            if not (skip_form_of and 'form-of' in (s.get('tags') or []))]


def collect_forms(r, names, forms):
    """Таблица «форма → (лемма, часть речи)» по записи dewikt: для частотности и разметки фраз.
    names — леммы, чьи записи-имена собственные (страны) тоже идут в таблицу."""
    w, pos, tags = r['word'], r.get('pos'), r.get('tags') or []
    if pos == 'abbrev' and 'noun' in tags and w in names:
        pos = 'noun'
    if pos not in WORD_POS and not (pos == 'name' and w in names):
        return
    if 'form-of' in tags:
        for s in r.get('senses', []):
            for fo in s.get('form_of') or []:
                if fo.get('word'):
                    forms[w].add((fo['word'], pos))
        return
    forms[w].add((w, pos))
    # Konjunktiv II основы — и формы своей леммы (möchte, möchtest — mögen и möchten: srcs.KJ2)
    for l in (l for l, b in srcs.KJ2.items() if b == w and pos == 'verb'):
        for x in {x for xs in srcs.verb_kj2(r, 'dewikt')['pres'].values() for x in xs}:
            forms[x].add((l, pos))
    for f in r.get('forms', []):
        x, t = (f.get('form') or '').strip(), set(f.get('tags') or [])
        # у существительного «feminine»/«diminutive» — это другое слово (Ärztin, Bänkchen);
        # вспомогательный глагол в таблице спряжения — не форма самого глагола
        if pos == 'noun' and t & {'feminine', 'masculine', 'neuter', 'diminutive', 'augmentative'}:
            continue
        if x and ' ' not in x and x not in srcs.ARTICLES and not t & SKIP_TAGS:
            forms[x].add((w, pos))


def form_names():
    """Имена собственные в таблице форм — от всех частей речи: таблица одна на весь словарь."""
    return set().union(*(p.form_names(set(p.seed())) for p in parts()))


def scan_dewikt(pos, wanted, forms, names) -> dict[str, list[Extract]]:
    """Записи dewikt этой части речи по порядку дампа и общая таблица «форма → (лемма, часть речи)»."""
    entries = collections.defaultdict(list)
    for r in srcs.jsonl(srcs.raw(WIKT['dewikt'])):
        collect_forms(r, names, forms)
        p = pos.entry(r, wanted)
        if not p:
            continue
        e, tail = pos.facts(r, 'dewikt')
        e.update(translations(r), de_gloss=glosses(r, 3, pos.glosses_skip_form_of), **tail)
        if m := pos.marks(r, e):
            e['marks'] = m
        entries[r['word']].append(e)
    return {w: pos.prefer(es) for w, es in entries.items()}


def scan_other(pos, kind, wanted, marks) -> dict[str, list[Extract]]:
    """Записи источника kind о наших леммах; у enwikt ещё пометы записей-форм: marks[лемма][поле][форма] = причина."""
    out = collections.defaultdict(list)
    for r in srcs.jsonl(srcs.raw(WIKT[kind])):
        if kind == 'enwikt' and r.get('pos') == pos.wikt and is_form_of(r):
            for lemma, field, x, why in srcs.enwikt_marks(r):
                if lemma in wanted and field in pos.check.MARKED:
                    marks[lemma].setdefault(field, {})[x] = why
        if not pos.other(r, wanted):
            continue
        e, tail = pos.facts(r, kind)
        if kind == 'enwikt':
            e['en'] = e.get('en') or glosses(r, 3, pos.glosses_skip_form_of)
        else:
            e['ru'] = [x for g in glosses(r, pos.ruwikt_senses, pos.glosses_skip_form_of)
                       for x in srcs.ru_items(g, pos.ru_labels)]
        e.update(tail)
        if any(e.get(k) for k in pos.keep) or e.get('ru') or e.get('en'):
            out[r['word']].append(e)
    return out


def write_forms(forms):
    """data/work: forms.json.gz (разметка фраз) и ranks.json.gz (ранг леммы по FrequencyWords)."""
    os.makedirs(srcs.WORK, exist_ok=True)
    with gzip.open(os.path.join(srcs.WORK, 'forms.json.gz'), 'wt', encoding='utf-8') as f:
        json.dump({k: sorted(v, key=str) for k, v in forms.items()}, f, ensure_ascii=False)
    lower = collections.defaultdict(set)
    for form, ls in forms.items():
        for lemma, _ in ls:
            lower[form.lower()].add(lemma.lower())
    ranks = srcs.freq_ranks(lower)
    with gzip.open(os.path.join(srcs.WORK, 'ranks.json.gz'), 'wt', encoding='utf-8') as f:
        json.dump(ranks, f, ensure_ascii=False)
    return ranks


def freedict(fd, lemma):
    return fd.get(lemma, []) or fd.get('sich ' + lemma, [])


# ——— голоса и переводы ———

def ordered(xs, line, field, sources):
    """Значения поля, самое подтверждённое первым (голоса — checks/words.votes по выписке); при равенстве —
    порядок dewikt."""
    return sorted(xs, key=lambda x: -wordcheck.votes(line, field, x, sources))


def dewikt_or(e, line, field, source='enwikt'):
    """Значения поля записи dewikt; пусто — все значения записей источника (у глагола: таблица возвратного
    у dewikt съехала). Существительное так не делает: пустое множественное у dewikt — «только ед. ч.»."""
    return list(dict.fromkeys(e[field] or [x for o in line[source] for x in o.get(field, [])]))


def ranked(cands, confirm):
    """Кандидаты без скобок, подтверждённые вторым источником — первыми."""
    xs = []
    for c in cands:
        for x in srcs.ru_items(c):
            if x not in xs:
                xs.append(x)
    ok = {srcs.norm(x) for c in confirm for x in srcs.ru_items(c)}
    return sorted(xs, key=lambda x: srcs.norm(x) not in ok)


def first_sense(tr):
    return tr.get('1') or next(iter(tr.values()), [])


def pick_ru(pos, e, hint, other, fd, own):
    """Перевод отбора, если словари его знают; иначе — перевод dewikt по первому значению записи.
    other — русские переводы записей ruwikt о том же значении; own — запись не изучаемая (только её таблица)."""
    first = first_sense(e['ru'])
    if own:
        return ', '.join(ranked(first, [])[:2]) or None
    known = {srcs.norm(x) for x in [x for v in e['ru'].values() for x in v] + other + fd}
    mine = srcs.ru_items(hint or '')
    if pos.partial_ru:
        # каждое слово отдельно; слово с уточнением («снимать деньги») — по первому слову, уточнение в скобки
        out = [x if srcs.norm(x) in known else f'{x.split()[0]} ({x.split(" ", 1)[1]})' for x in mine
               if srcs.norm(x) in known or ' ' in x and srcs.norm(x.split()[0]) in known]
        if out:
            return ', '.join(out)
    elif mine and all(srcs.norm(x) in known for x in mine):
        return ', '.join(mine)
    xs = ranked(first, other) or ranked(other, []) or ranked(fd, [])
    return ', '.join(xs[:2]) or None


def pick_en(pos, e, gl, own, ru):
    """Английский — из первого значения записи dewikt (у en_by_ru — из значения выбранного ru),
    подтверждённое глоссами enwikt первым; нет у dewikt — первая глосса."""
    tr = e['en']
    k = None
    if pos.en_by_ru:
        mine = {srcs.norm(x) for x in srcs.ru_items(ru or '')}
        k = next((k for k, xs in e['ru'].items() if mine & {srcs.norm(x) for x in xs} and tr.get(k)), None)
    first = tr.get(k) if k else first_sense(tr)
    if own:
        return ', '.join(ranked(first, [])[:2]) or None
    xs = ranked(first, gl) or ranked(gl[:1], [])
    return ', '.join(xs[:2]) or None


# ——— сборка ———

def build(pos) -> tuple[list[Word], list[Evidence], list[str], list[str]]:
    """Записи слов и строки выписки по data/raw; пишет только data/work: таблицу форм и ранги — общий шаг,
    его делает прогон любой части речи (таблица одна, от всех частей речи)."""
    S = pos.seed()
    lemmas = set(S)
    print(f'{pos.name}: лемм {len(lemmas)}', flush=True)
    wanted = pos.wanted(lemmas)
    forms = collections.defaultdict(set)
    dew = scan_dewikt(pos, wanted, forms, form_names())
    print(f'dewikt: записей {sum(map(len, dew.values()))} у {len(dew)} лемм', flush=True)
    rk = write_forms(forms)
    marks = collections.defaultdict(dict)
    other = {k: scan_other(pos, k, wanted, marks) for k in ('enwikt', 'ruwikt')}
    other.update(pos.extra(lemmas))
    other = {k: other[k] for k in pos.sources}
    print(', '.join(f'{k}: {len(v)} лемм' for k, v in other.items()), flush=True)
    fd = srcs.freedict()
    counts = srcs.freq_counts()
    owners = collections.defaultdict(set)
    for x, ls in forms.items():
        owners[x.lower()] |= {lemma for lemma, _ in ls}
    have = wordcheck.load_words(pos.name)
    ctx = {'other': {k: other[k] for k in ('enwikt', 'ruwikt')}, 'seen': pos.check.seen(have)}
    records, lines, missing, notes = [], [], [], []
    for lemma in sorted(lemmas, key=str.lower):
        es, extra = dew.get(lemma, []), {}
        own_l = {k: v.get(lemma, []) for k, v in other.items()}
        if not es:
            fb = pos.fallback(lemma, S[lemma], dew, ctx['other'])
            if not fb:
                missing.append(lemma)
                continue
            es, upd, extra = fb
            own_l.update(upd)
            if extra.get('note'):
                notes.append(extra.pop('note'))
        line = {'lemma': lemma,
                'dewikt': [{k: e[k] for k in pos.dewikt_keys if k in e} if pos.dewikt_keys else e for e in es]
                if dew.get(lemma) or extra.get('head') or extra.get('from') else [],
                **own_l, 'freedict': freedict(fd, lemma), 'rank': rk.get(lemma.lower())}
        line.update(extra)
        if lemma in marks:
            line['enwikt_marks'] = {k: dict(sorted(v.items())) for k, v in sorted(marks[lemma].items())}
        if c := corpus(pos, line, counts, owners):
            line['corpus'] = c
        t = max(range(len(es)), key=lambda i: (pos.taught_score(es[i], S[lemma], other['ruwikt'].get(lemma, [])), -i))
        for i, e in enumerate(es):
            records.append(record(pos, i, e, lemma, len(es), S[lemma], i == t, line, ctx))
        lines.append(line)
    return records, lines, missing, notes


def corpus(pos, line, counts, owners):
    """Счёт в корпусе (FrequencyWords, в нём всё строчными) у форм клеток pos.check.MARKED, где у источников больше
    одной формы: по нему основная форма (words.corpus_first); у клеток pos.counted — всегда, с леммой и дательным мн. ч.
    (Musik 59500, Musiken 3). Только однозначные формы — по таблице форм dewikt они только этой леммы (schale — ещё и
    Schale, schal; «ball an» — Ball): у омонима счёт ничего не говорит."""
    out = {}
    mine = {line['lemma']}
    for cell in pos.check.MARKED:
        xs = {x for src in ('dewikt',) + pos.sources for e in line.get(src, []) for x in e.get(cell, [])}
        if cell in pos.counted:
            xs |= mine | {x + 'n' for x in xs if not x.endswith(('n', 's'))}
        if len(xs) > 1:
            out.update({x: counts.get(k, 0) for x in xs if owners.get(k := x.split()[0].lower()) == mine})
    return dict(sorted(out.items()))


def record(pos, i, e: Extract, lemma, n, info, taught, line: Evidence, ctx) -> Word:
    rid = f'{pos.key}:{lemma}' + (f':{i + 1}' if i else '')
    # ruwikt, FreeDict и глоссы enwikt не говорят, какое из значений dewikt переводят:
    # они доказывают только изучаемую запись, у остальных — лишь таблица перевода самой записи
    own = n > 1 and not taught
    ru_other = [x for c in pos.match(e, line['ruwikt'], line) for x in c['ru']]
    fd = line['freedict'] if pos.freedict_votes(line) else []
    ru = pick_ru(pos, e, info.get('ru') if taught else None, ru_other, fd, own)
    rec = {'id': rid, 'lemma': lemma, **pos.head(line)}
    if n > 1 and ru:
        rec['sense'] = srcs.ru_items(ru)[0]
    rec.update(pos.fields(rid, e, lemma, line, ctx))
    # пометы ruwikt («разг. папа») — только в выписке: выбор перевода по ним не меняется
    rec['ru'] = srcs.strip_labels(ru)
    rec['en'] = srcs.strip_labels(pick_en(pos, e, [g for c in pos.match(e, line['enwikt'], line) for g in c['en']], own, ru))
    rec['freq'] = srcs.bucket(line['rank'])
    rec['level'] = info.get('lv') if taught else None
    rec['decided'] = {}
    rec['skip'] = {}
    return rec


# ——— запись ———

def letter(lemma):
    first = lemma[0].lower().translate(str.maketrans('äöü', 'aou'))
    return first if first.isalpha() else '_'


def dump_words(records, name):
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


def evidence_text(lines):
    return ''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in lines)


def dump_evidence(lines, name):
    os.makedirs(os.path.join(ROOT, 'evidence'), exist_ok=True)
    with open(os.path.join(ROOT, 'evidence', f'{name}.jsonl'), 'w', encoding='utf-8') as f:
        f.write(evidence_text(lines))


def merge(records: list[Word], have: list[Word]) -> tuple[list[Word], list[Word]]:
    """Слияние импорта со словами: записи, которые уже есть в words/, остаются как есть (решения, правки);
    новые id — из импорта. Записи только в words/ остаются, verify --full о них скажет."""
    old = {w['id']: w for w in have}
    new = [r for r in records if r['id'] not in old]
    return [old.get(r['id'], r) for r in records] + [w for i, w in old.items() if i not in {r['id'] for r in records}], new


def main(pos):
    records, lines, missing, notes = build(pos)
    out, new = merge(records, wordcheck.load_words(pos.name))
    dump_evidence(lines, pos.name)
    dump_words(out, pos.name)
    print(f'записей: {len(out)}, новых: {len(new)} {", ".join(r["id"] for r in new[:20])}; '
          f'лемм без источника: {len(missing)} {", ".join(missing)}')
    if notes:
        print('  ' + ', '.join(notes))


if __name__ == '__main__':
    sys.exit('запуск — через tools/import_<часть речи>.py')
