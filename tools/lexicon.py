"""Общий конвейер импорта слов любой части речи: words/<pos>/*.yaml и evidence/<pos>.jsonl из data/raw.

Импорт разовый: дальше правда — words/, их правят руками; повторный прогон стирает решения `decided`.
Часть речи объявляет своё (`Pos` ниже): список лемм, какие записи словарей её, как извлечь формы
из записи каждого источника (сами извлечения — в srcs.py: noun_forms, verb_forms…), какие записи
других источников описывают то же значение, поля записи и порядок первой формы. Всё остальное —
проходы по источникам, голоса, выбор записи и перевода, частотность, запись слов и выписок — одно.
"""
import collections, gzip, json, os, subprocess

import yaml

import srcs

ROOT = srcs.ROOT
WORD_POS = {'noun', 'verb', 'adj', 'adv', 'pron', 'det', 'article', 'num', 'prep', 'conj', 'intj', 'particle'}
SKIP_TAGS = {'auxiliary', 'table-tags', 'inflection-template', 'class', 'obsolete', 'archaic', 'abbreviation'}
WIKT = {'dewikt': 'dewikt.jsonl.gz', 'enwikt': 'kaikki-de.jsonl', 'ruwikt': 'kaikki-ru-de.jsonl'}


class Pos:
    """Что объявляет часть речи. Значения по умолчанию — общие."""
    key = ''              # префикс id: n, v
    name = ''             # words/<name>/, evidence/<name>.jsonl
    wikt = ''             # часть речи в дампах Викисловарей
    sources = ('enwikt', 'ruwikt')   # голоса вне dewikt, в порядке выписки
    keep = ()             # поля-формы: запись другого источника берём, если в ней есть хоть одно (или перевод)
    glosses_skip_form_of = False     # глоссы без значений-ссылок «форма слова …»
    ruwikt_senses = 3     # сколько значений ruwikt идёт в перевод; None — все
    partial_ru = False    # перевод отбора — подтверждёнными словами по одному, с уточнением в скобках
    en_by_ru = False      # en — из того значения dewikt, чей ru выбран
    dewikt_keys = None    # поля записи dewikt в выписке; None — все
    makes_forms = False   # этот прогон строит общую таблицу «форма → лемма» и ранги (data/work)

    def seed(self):
        """лемма → {lv, ru, …}: список лемм и решения отбора."""
        raise NotImplementedError

    def wanted(self, lemmas):
        return lemmas

    def entry(self, r, wanted):
        """Часть речи записи dewikt, если запись — наша; иначе None."""
        return self.wikt if r.get('pos') == self.wikt and r['word'] in wanted and not is_form_of(r) else None

    def other(self, r, wanted):
        return r.get('pos') == self.wikt and r['word'] in wanted and not is_form_of(r)

    def facts(self, r, kind):
        """(формы записи источника kind, хвост после переводов) — словари полей."""
        raise NotImplementedError

    def prefer(self, es):
        return es

    def extra(self, lemmas):
        """Источники вне Викисловаря: {источник: {лемма: [формы]}}."""
        return {}

    def fallback(self, lemma, info, dew, other):
        """Леммы нет в dewikt: (записи, {источник: записи}, поля выписки) или None — лемма пропадает."""
        return None

    def match(self, e, cands):
        """Записи другого источника о том же значении, что запись dewikt e."""
        return cands

    def taught_score(self, e, info, ruwikt):
        """Насколько запись e — та, что имел в виду отбор (больше — лучше)."""
        mine = {srcs.norm(x) for x in srcs.ru_items(info.get('ru') or '')}
        return (len(mine & {srcs.norm(x) for v in e['ru'].values() for x in v}),)

    def seen(self):
        """Счёт значений во фразах — для порядка первой формы (у глагола: формы по лицам, aux)."""
        return {}

    def head(self, line):
        """Поля записи между lemma и sense (у существительного — compound)."""
        return {}

    def fields(self, rid, e, lemma, line, ctx):
        """Поля-факты записи в порядке схемы."""
        raise NotImplementedError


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
    for f in r.get('forms', []):
        x, t = (f.get('form') or '').strip(), set(f.get('tags') or [])
        # у существительного «feminine»/«diminutive» — это другое слово (Ärztin, Bänkchen);
        # вспомогательный глагол в таблице спряжения — не форма самого глагола
        if pos == 'noun' and t & {'feminine', 'masculine', 'neuter', 'diminutive', 'augmentative'}:
            continue
        if x and ' ' not in x and x not in srcs.ARTICLES and not t & SKIP_TAGS:
            forms[x].add((w, pos))


def scan_dewikt(pos, wanted, forms=None):
    """Записи dewikt этой части речи по порядку дампа; заодно — таблица форм, если она нужна."""
    entries = collections.defaultdict(list)
    for r in srcs.jsonl(srcs.raw(WIKT['dewikt'])):
        if forms is not None:
            collect_forms(r, wanted, forms)
        p = pos.entry(r, wanted)
        if not p:
            continue
        e, tail = pos.facts(r, 'dewikt')
        e.update(translations(r), de_gloss=glosses(r, 3, pos.glosses_skip_form_of), **tail)
        entries[r['word']].append(e)
    return {w: pos.prefer(es) for w, es in entries.items()}


def scan_other(pos, kind, wanted):
    out = collections.defaultdict(list)
    for r in srcs.jsonl(srcs.raw(WIKT[kind])):
        if not pos.other(r, wanted):
            continue
        e, tail = pos.facts(r, kind)
        if kind == 'enwikt':
            e['en'] = e.get('en') or glosses(r, 3, pos.glosses_skip_form_of)
        else:
            e['ru'] = [x for g in glosses(r, pos.ruwikt_senses, pos.glosses_skip_form_of) for x in srcs.ru_items(g)]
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


def ranks():
    """Ранг леммы (lower) — общая таблица data/work/ranks.json.gz: её строит прогон с makes_forms."""
    with gzip.open(os.path.join(srcs.WORK, 'ranks.json.gz'), 'rt', encoding='utf-8') as f:
        return json.load(f)


def freedict(fd, lemma):
    return fd.get(lemma, []) or fd.get('sich ' + lemma, [])


# ——— голоса и переводы ———

def votes(field, value, lemma, other):
    return sum(any(value in e.get(field, []) for e in other[src].get(lemma, [])) for src in other)


def ordered(field, entry, lemma, other):
    """Значения поля из dewikt, самое подтверждённое первым; при равенстве — порядок dewikt."""
    return sorted(entry[field], key=lambda x: -votes(field, x, lemma, other))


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

def build(pos):
    """Записи слов и строки выписки по data/raw; пишет только data/work (если makes_forms)."""
    S = pos.seed()
    lemmas = set(S)
    print(f'{pos.name}: лемм {len(lemmas)}', flush=True)
    wanted = pos.wanted(lemmas)
    forms = collections.defaultdict(set) if pos.makes_forms else None
    dew = scan_dewikt(pos, wanted, forms)
    print(f'dewikt: записей {sum(map(len, dew.values()))} у {len(dew)} лемм', flush=True)
    rk = write_forms(forms) if pos.makes_forms else ranks()
    other = {k: scan_other(pos, k, wanted) for k in ('enwikt', 'ruwikt')}
    other.update(pos.extra(lemmas))
    other = {k: other[k] for k in pos.sources}
    print(', '.join(f'{k}: {len(v)} лемм' for k, v in other.items()), flush=True)
    fd = srcs.freedict()
    ctx = {'other': {k: other[k] for k in ('enwikt', 'ruwikt')}, 'all': other, 'seen': pos.seen()}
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
                'dewikt': [{k: e[k] for k in pos.dewikt_keys} if pos.dewikt_keys else e for e in es]
                if dew.get(lemma) or extra.get('head') else [],
                **own_l, 'freedict': freedict(fd, lemma), 'rank': rk.get(lemma.lower())}
        line.update(extra)
        t = max(range(len(es)), key=lambda i: (pos.taught_score(es[i], S[lemma], other['ruwikt'].get(lemma, [])), -i))
        for i, e in enumerate(es):
            records.append(record(pos, i, e, lemma, len(es), S[lemma], i == t, line, ctx))
        lines.append(line)
    return records, lines, missing, notes


def record(pos, i, e, lemma, n, info, taught, line, ctx):
    rid = f'{pos.key}:{lemma}' + (f':{i + 1}' if i else '')
    # ruwikt, FreeDict и глоссы enwikt не говорят, какое из значений dewikt переводят:
    # они доказывают только изучаемую запись, у остальных — лишь таблица перевода самой записи
    own = n > 1 and not taught
    ru_other = [x for c in pos.match(e, line['ruwikt']) for x in c['ru']]
    ru = pick_ru(pos, e, info.get('ru') if taught else None, ru_other, line['freedict'], own)
    rec = {'id': rid, 'lemma': lemma, **pos.head(line)}
    if n > 1 and ru:
        rec['sense'] = srcs.ru_items(ru)[0]
    rec.update(pos.fields(rid, e, lemma, line, ctx))
    rec['ru'] = ru
    rec['en'] = pick_en(pos, e, [g for c in pos.match(e, line['enwikt']) for g in c['en']], own, ru)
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


def main(pos):
    records, lines, missing, notes = build(pos)
    dump_evidence(lines, pos.name)
    dump_words(records, pos.name)
    print(f'записей: {len(records)}; лемм без источника: {len(missing)} {", ".join(missing)}')
    if notes:
        print('  ' + ', '.join(notes))
