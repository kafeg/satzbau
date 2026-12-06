"""Чтение источников из data/raw: только то, что в них написано, без догадок."""
import collections, gzip, json, math, os, re, tarfile
from typing import Any, TypedDict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, 'data', 'raw')
WORK = os.path.join(ROOT, 'data', 'work')

GENDER = {'masculine': 'm', 'feminine': 'f', 'neuter': 'n'}
ARTICLES = {'der', 'die', 'das', 'den', 'dem', 'des', '—', '-', ''}
STRESS = re.compile('[̀́]')
# доля правила на фразах или словах курса: правило верно у трёх из четырёх и чаще. Слабее — не правило: не клетка
# (cells), не звук алфавита (letters), не Präteritum в речи (past), не подсказка (hints: слабое правило ничего не
# объясняет, а с «исключением» почти у каждого слова учит неверному ожиданию). Проверяет verify.py.
MIN_SHARE = 0.75


def raw(name):
    return os.path.join(RAW, name)


def jsonl(path, lang='de'):
    opener = gzip.open if path.endswith('.gz') else open
    needle = f'"lang_code": "{lang}"'
    with opener(path, 'rt', encoding='utf-8') as f:
        for line in f:
            if needle in line:
                r = json.loads(line)
                if r.get('lang_code') == lang:
                    yield r


def _add(xs, x):
    if x and x not in ARTICLES and x not in xs:
        xs.append(x)


def noun_forms(r) -> dict[str, Any]:
    """Род, множественное и родительный ед. ч. из записи Викисловаря (любого из трёх)."""
    plural, gen = [], []
    for f in r.get('forms', []):
        t, x = set(f.get('tags') or []), (f.get('form') or '').strip()
        if t & {'obsolete', 'archaic', 'dialectal', 'rare', 'table-tags', 'inflection-template',
                'diminutive', 'feminine', 'masculine', 'neuter'} or ' ' in x:
            continue
        if 'plural' in t and ('nominative' in t or t == {'plural'}):
            _add(plural, x)
        if 'genitive' in t and ('singular' in t or t == {'genitive'}):
            _add(gen, x)
    return dict(gender=[GENDER[t] for t in r.get('tags', []) if t in GENDER], plural=plural, gen_sg=gen)


def enwikt_gender(r):
    """У английского Викисловаря род — в заголовке: «Bank f (genitive …, plural …)»."""
    out = []
    for h in r.get('head_templates', []):
        m = re.match(r'^\S+ ((?:[mfn]|pl)(?: (?:or|,) (?:[mfn]|pl))*)\b', h.get('expansion', ''))
        if m:
            for g in re.findall(r'\b([mfn])\b', m.group(1)):
                if g not in out:
                    out.append(g)
    return out


# пометы ruwikt перед переводом: «разг.», «мн. ч.», «ж.-д.», «sich ~», управление «G», «auf A»
LABELS = re.compile(r'^(?:(?:[а-яё-]+\.|sich ~|(?:[a-zäöü]+ )?[GDA]\b)\s*)+')


def strip_labels(text):
    """Перевод записи без помет ruwikt и лишних пробелов; слова, порядок и скобки — те же."""
    out = []
    for x in (text or '').split(','):
        x = re.sub(r'\s+', ' ', x).strip()
        if re.search('[а-яё]', x):
            x = LABELS.sub('', x)
        if x and x not in out:
            out.append(x)
    return ', '.join(out) or None


def bare(x):
    return re.sub(r'(ся|сь)$', '', norm(x))


def names(x, t, lang):
    """Слово перевода t — форма перевода x. По-русски — та же основа (без -ся и двух последних букв) и не длиннее x
    больше чем на три буквы: «матери» ~ «мать», «двигайся» ~ «двигаться», но «который» не «кот». По-английски — слово
    целиком или с правильным окончанием (-s, -es, -d, -ed, -ing; move → moving): «couldn't» не «court»."""
    if lang != 'ru':
        return t in {x + e for e in ('', 's', 'es', 'd', 'ed', 'ing')} or (x.endswith('e') and t == x[:-1] + 'ing')
    x, t = bare(x), bare(t)
    return t.startswith(x[:max(3, len(x) - 2)]) and len(t) <= len(x) + 3


def translates(tr_word, tr, lang, phrases=False):
    """Называет ли перевод фразы tr (на lang) перевод слова tr_word («скамья, скамейка»): слово — по names; из нескольких
    слов («добрый день») — подстрокой, если phrases, иначе не в счёт."""
    if not tr or not tr_word:
        return False
    low = tr.lower().replace('ё', 'е')
    ws = set(re.findall(r'\w+', low))
    return any(any(names(norm(x), t, lang) for t in ws) if ' ' not in x else phrases and norm(x) in low
               for x in ru_items(tr_word))


def ru_items(text, labels=False):
    """«скамья, скамейка; парта» → ['скамья', 'скамейка', 'парта']: только короткие слова. labels — снять пометы
    ruwikt перед переводом («разг.», «ж.-д.», «sich ~», управление «G», «auf A») и лишние пробелы."""
    text = STRESS.sub('', re.sub(r'\([^)]*\)|\[[^]]*\]', '', text or ''))
    out = []
    for x in re.split(r'[,;]', text):
        # обрывок скобки, разрезанной по запятой источником: «bark ( at someone», «something )»
        x = re.sub(r'\(.*$|^[^(]*\)', '', x).strip()
        if labels and re.search('[а-яё]', x):
            x = re.sub(r'\s+', ' ', LABELS.sub('', x))
        if x and len(x.split()) <= 3 and x not in out:
            out.append(x)
    return out


def norm(s):
    return STRESS.sub('', s).lower().replace('ё', 'е').strip()


def freedict():
    """lemma → [русские переводы]; .tei читается прямо из tar.xz."""
    out = collections.defaultdict(list)
    with tarfile.open(raw('freedict-deu-rus.src.tar.xz'), 'r:xz') as t:
        for m in t.getmembers():
            if m.name.endswith('.tei'):
                f = t.extractfile(m)
                assert f, m.name
                tei = f.read().decode('utf-8')
                break
    for m in re.finditer(r'<entry.*?</entry>', tei, re.S):
        e = m.group(0)
        o = re.search(r'<orth>([^<]+)</orth>', e)
        if o:
            for q in re.findall(r'<quote>([^<]+)</quote>', e):
                for x in ru_items(q):
                    if x not in out[o.group(1)]:
                        out[o.group(1)].append(x)
    return out


def freq_ranks(form_lemmas):
    """Ранг леммы (lower) по сумме частот её форм. Форма нескольких лемм засчитывается каждой."""
    counts = collections.defaultdict(float)
    with open(raw('de_full.txt'), encoding='utf-8') as f:
        for line in f:
            w, _, n = line.rstrip('\n').rpartition(' ')
            if not w or not n.isdigit():
                continue
            ls = sorted(form_lemmas.get(w) or (w,))
            for lemma in ls:
                counts[lemma] += int(n) / len(ls)
    # порядок сложения и равные счёты — детерминированно: иначе ранг пляшет на ±1 от прогона к прогону
    return {l: i + 1 for i, (l, _) in enumerate(sorted(counts.items(), key=lambda kv: (-round(kv[1], 6), kv[0])))}


def freq_counts():
    """Форма (lower) → сколько раз в FrequencyWords: корпус для порядка форм (words.corpus_first)."""
    out = {}
    with open(raw('de_full.txt'), encoding='utf-8') as f:
        for line in f:
            w, _, n = line.rstrip('\n').rpartition(' ')
            if w and n.isdigit():
                out[w] = out.get(w, 0) + int(n)
    return out


# Пометы форм (docs/data-model.md, «Пометы форм»): форма другого значения, региональная или устаревшая в запись без
# decided не идёт. dewikt пишет это у значений («Plural 2») и в примечаниях, enwikt — тегами записей-форм.
MARK_TAGS = {'archaic', 'obsolete', 'dated', 'dialectal', 'regional', 'nonstandard'}
_REGIONAL = re.compile(r'Süddeutschland|süddeutsch|norddeutsch|Österreich|österreichisch|Schweiz|schweizerisch|'
                       r'landschaftlich|regional|Dialekt|mundartlich')
_OLD = re.compile(r'veraltet|nicht korrekt')
_PLURAL_K = re.compile(r'\bPlural (\d)\b')


# регион у рода — шире, чем у форм: в примечаниях о роде регион чаще назван землёй или диалектом
_GENDER_REGION = re.compile(_REGIONAL.pattern + r'|bairisch|Bayern|schwäbisch|[Aa]lemannisch|hessisch|Wien|österreich')
_GENDER_STD = re.compile(r'gemeindeutsch|[Ss]tandard|hochsprachlich|überwieg')
_GENDER_WORDS = {'m': r'Maskulin\w*|maskulin\w*|männlich\w*', 'f': r'Feminin\w*|feminin\w*|weiblich\w*',
                 'n': r'Neutrum|neutral\w*|sächlich\w*'}
_ART = {'m': 'der', 'f': 'die', 'n': 'das'}


def dewikt_gender_marks(r, genders):
    """Региональный род записи dewikt по примечаниям: {род: причина}. Род назван словом (Maskulinum, sächlich, weiblich…)
    или артиклем с леммой («der Radio»). В предложении со словом о регионе (Österreich, bairisch, landschaftlich…) род
    региональный, если он там один («Das maskuline Genus ist in Österreich …») или назван после региона («gemeindeutsch
    ein Femininum, in Österreich … auch ein Maskulinum»); род в части предложения (до запятой) со словом о норме
    (gemeindeutsch, Standard…, hochsprachlich, überwiegt) — не региональный. Помечены все рода — не помечен ни один."""
    out = {}
    lemma = re.escape(r['word'])
    for note in r.get('notes') or []:
        for sent in re.split(r'(?<=[^\d][.;])\s+', note):
            k = _GENDER_REGION.search(sent)
            if not k:
                continue
            at = {g: ps for g in genders
                  if (ps := [m.start() for m in re.finditer(rf'\b(?:{_GENDER_WORDS[g]})\b|\b{_ART[g]}\s+„?{lemma}\b', sent)])}
            std = {g for g, ps in at.items() for c in re.finditer(r'[^,]+', sent)
                   if _GENDER_STD.search(c.group()) and any(c.start() <= p < c.end() for p in ps)}
            for g, ps in at.items():
                if g not in std and (len(at) == 1 or max(ps) > k.start()):
                    out.setdefault(g, 'dewikt: региональный род')
    return {} if set(out) >= set(genders) else out


def dewikt_marks(r, forms, plural):
    """Пометы форм записи dewikt: {форма: причина}. forms — формы записи; plural — это формы множественного по
    порядку таблицы («Plural 2» — вторая). Значение с «Plural k» (k ≥ 2), которого нет у первого значения, — форма k
    другого значения (Mannen у Mann). Предложение примечания с формой (по имени, «Plural k», «s-Plural», «-wägen»)
    и словом о регионе или устаревании — региональная или устаревшая; с «(Bedeutung» — другого значения. Форма после
    артикля в примечании — это слово в ед. ч. («die Spachtel»), не форма; форма, равная лемме, по имени — сама лемма
    («benutzen wird eher in Deutschland verwendet»), если перед ней нет «Form», «Plural» («die Form Staat … veraltet»)."""
    out = {}
    def put(x, why):
        out.setdefault(x, why)
    senses = r.get('senses') or []
    if plural and senses:
        first = set(_PLURAL_K.findall(' '.join(senses[0].get('raw_tags') or [])))
        for s in senses[1:]:
            for k in _PLURAL_K.findall(' '.join(s.get('raw_tags') or [])):
                if k != '1' and k not in first and int(k) <= len(forms):
                    put(forms[int(k) - 1], f'dewikt: Plural {k} — значение {s.get("sense_index")}')
    for note in r.get('notes') or []:
        # предложение кончается точкой не после цифры: «bis ins 18. Jahrhundert» — то же предложение
        for sent in re.split(r'(?<=[^\d][.;])\s+', note):
            why = ('другое значение' if '(Bedeutung' in sent else 'региональная' if _REGIONAL.search(sent)
                   else 'устаревшая' if _OLD.search(sent) else None)
            if not why:
                continue
            named = {x for x in forms if re.search(rf'(?<![\w-])(?<!der )(?<!die )(?<!das ){re.escape(x)}(?![\w-])', sent)
                     and (x != r['word'] or re.search(rf'\b(?:Form|Plural|Pluralform) {re.escape(x)}(?![\w-])', sent))}
            if plural:
                named |= {forms[int(k) - 1] for k in _PLURAL_K.findall(sent) if 0 < int(k) <= len(forms)}
                named |= {x for x in forms if 's-Plural' in sent and x == r['word'] + 's'}
                named |= {x for suf in re.findall(r'(?<![\w-])-(\w{3,})', sent) for x in forms if x.endswith(suf)}
            for x in forms:
                if x in named:
                    put(x, f'dewikt: {why}')
    return out


def enwikt_marks(r):
    """Запись-форма enwikt с пометой: [(лемма, клетка, форма, причина)] — клетка plural, у глагола лицо Präsens (2s),
    Präteritum (past2s, без лица — past3s) или Imperativ du, ihr. Клетка — по тегам значения: «sollt» archaic только у du, у ihr — нет; Schiffe archaic — дательный ед. ч."""
    out = []
    for s in r.get('senses') or []:
        t = set(s.get('tags') or [])
        why = t & MARK_TAGS
        person = next((_PERSON[k] for k in _PERSON if k in t), None)
        number = 's' if 'singular' in t else 'p' if 'plural' in t else None
        if r.get('pos') == 'verb':
            slot = f'{person}{number}' if person and number else None
            field = ('du' if number == 's' else 'ihr') if 'imperative' in t and number else \
                slot if 'present' in t and slot else 'past' + (slot or '3s') if 'preterite' in t else None
        else:
            field = 'plural' if 'plural' in t and 'singular' not in t else None
        for fo in s.get('form_of') or [] if why and field else []:
            if fo.get('word'):
                out.append((fo['word'], field, r['word'], 'enwikt: ' + ', '.join(sorted(why))))
    return out


def bucket(rank):
    """Ранг вверх до сотни в первой тысяче, до тысячи дальше, до 50 000; ниже — None."""
    if not rank or rank > 50000:
        return None
    return math.ceil(rank / 100) * 100 if rank <= 1000 else math.ceil(rank / 1000) * 1000


PERSONS = ('1s', '2s', '3s', '1p', '2p', '3p')
# поля выписки Präteritum по лицам; past3s — основная форма (war, ging)
PAST = tuple('past' + p for p in PERSONS)
# лемма → глагол, чей Konjunktiv II она есть: своей записи с формами в словарях нет, а учат её отдельным модальным
# (de.wikipedia «Modalverb»: möchte «oft als selbständiges Modalverb … empfunden»). Формы — Konjunktiv II основы
# по dewikt, enwikt и ltdict (verb_kj2), значение — помеченное «в Konjunktiv II»; Präteritum и Partizip II нет.
KJ2 = {'möchten': 'mögen'}
IMP = ('du', 'ihr', 'Sie')
_PERSON = {'first-person': '1', 'second-person': '2', 'third-person': '3'}
_PRONOUN = {'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'er/sie/es'}
_NOT_FORM = {'subordinate-clause', 'multiword-construction', 'obsolete', 'archaic', 'dialectal', 'rare', 'poetic'}
REFLEXIVE = {'mich', 'dich', 'sich', 'uns', 'euch'}
_HEADER = re.compile(r'^(Sg|Pl)\. \d\. Pers\.$|^Höflichkeitsform$')


def _slot(t):
    p = next((_PERSON[x] for x in t if x in _PERSON), None)
    n = 's' if 'singular' in t else 'p' if 'plural' in t else None
    return p + n if p and n else None


class Verb(TypedDict):
    """Формы глагола из записи одного источника."""
    pres: dict[str, list[str]]   # лицо (PERSONS) → формы
    past: dict[str, list[str]]   # Präteritum: лицо (PERSONS) → формы
    pp: list[str]
    aux: list[str]
    imp: dict[str, list[str]]    # кому (IMP) → формы
    refl: bool


class LtVerb(Verb):
    """Глагол словаря LanguageTool: ещё отделяемая приставка, слабый ли, модальный ли, Konjunktiv II по лицам."""
    sep: str | None
    both: bool
    weak: bool
    mod: bool
    kj2: dict[str, list[str]]


def _verb() -> Verb:
    return {'pres': {p: [] for p in PERSONS}, 'past': {p: [] for p in PERSONS}, 'pp': [], 'aux': [], 'imp': {k: [] for k in IMP}, 'refl': False}


def _put(xs, x):
    if x and x not in xs:
        xs.append(x)


def verb_forms(r, kind) -> Verb:
    """Präsens и Präteritum по лицам, Partizip II, вспомогательный и Imperativ из записи
    dewikt или enwikt. Формы главного предложения: «stehe auf», не «aufstehe»."""
    v, head = _verb(), _verb()
    forms = r.get('forms', [])
    # таблица возвратного у wiktextract съезжает на столбец (заголовки «Sg. 1. Pers.» вместо форм,
    # изъявительное помечено Konjunktiv I): такую таблицу не читаем, берём строки заголовка статьи
    broken = kind == 'dewikt' and any(_HEADER.match(f.get('form') or '') for f in forms)
    if broken:
        forms = [f for f in forms if 'Flexion:' not in (f.get('source') or '')]
        v['refl'] = any((f.get('form') or '').startswith('sich ') for f in r.get('forms', []))
        pres = [f['form'] for f in forms if f.get('tags') == ['present']]
        if len(pres) == 3:
            for p, x in zip(PERSONS, pres):
                v['pres'][p] = [x]
    for f in forms:
        t, x = set(f.get('tags') or []), (f.get('form') or '').strip().rstrip('!').strip()
        if not x or t & _NOT_FORM:
            continue
        # таблица возвратного: «ich freue mich» — форма глагола без местоимения, возвратность отдельно
        ws = x.split()
        if len(ws) > 1 and REFLEXIVE & set(ws[1:]) and 'participle-2' not in t:
            v['refl'] = True
            x = ' '.join(w for i, w in enumerate(ws) if i == 0 or w not in REFLEXIVE)
        if kind == 'dewikt' and 'Flexion:' not in (f.get('source') or ''):
            # строки заголовка: та же таблица короче, без лиц — только как запасной голос
            if t == {'past'}:
                _put(head['past']['3s'], x)
            elif 'participle-2' in t:
                _put(head['pp'], x)
            elif t == {'auxiliary', 'perfect'} and x in ('haben', 'sein'):
                _put(v['aux'], x)
            elif t == {'imperative', 'singular'}:
                _put(head['imp']['du'], x)
            elif t == {'imperative', 'plural'}:
                _put(head['imp']['ihr'], x)
            continue
        if kind == 'dewikt':
            # вторая таблица «sich waschen»: возвратность есть, формы те же, а пометы времени у неё сбиты
            if 'reflexive' in t:
                v['refl'] = True
                continue
            if 'active' not in t or t & {'perfect', 'pluperfect', 'future'}:
                continue
            if 'imperative' in t and 'present' in t:
                k = 'Sie' if 'honorific' in t else 'du' if 'singular' in t else 'ihr' if 'plural' in t else None
                if k:
                    _put(v['imp'][k], x)
                continue
            s = _slot(t)
            ws = x.split()
            if ws and ws[0] in _PRONOUN:
                ws = ws[1:]
            x = ' '.join(ws)
            if s and 'indicative' in t and 'present' in t:
                _put(v['pres'][s], x)
            elif s and 'indicative' in t and 'past' in t:
                _put(v['past'][s], x)
            elif {'participle', 'perfect', 'passive'} <= t:
                _put(head['pp'], x)
            continue
        if t & {'subjunctive', 'subjunctive-i', 'subjunctive-ii'}:
            continue
        s = _slot(t)
        if 'imperative' in t and 'second-person' in t:
            _put(v['imp']['du' if 'singular' in t else 'ihr'], x)
        elif s and {'indicative', 'present'} <= t:
            _put(v['pres'][s], x)
        elif s and {'indicative', 'preterite'} <= t:
            _put(v['past'][s], x)
        elif t == {'past'}:
            _put(head['past']['3s'], x)
        elif {'participle', 'past'} <= t:
            _put(v['pp'], x)
        elif t == {'auxiliary'}:
            for a in re.split(r'\s+or\s+|,\s*', x):
                if a in ('haben', 'sein'):
                    _put(v['aux'], a)
    if kind == 'dewikt':
        # таблица спряжения у омонимов одна на все записи (überholen: holt über и überholt), а строки
        # заголовка — свои у каждой: по ним оставляем формы этой записи
        hp = [f['form'] for f in r.get('forms', []) if f.get('tags') == ['present'] and 'Flexion:' not in (f.get('source') or '')]
        if hp:
            sep = any(' ' in x for x in hp)
            for p in PERSONS:
                xs = [x for x in v['pres'][p] if (' ' in x) == sep or x.endswith(('mich', 'dich', 'sich'))]
                if p in ('1s', '2s', '3s'):
                    xs = [x for x in xs if x in hp] or xs
                v['pres'][p] = xs
            for p in PERSONS:
                v['past'][p] = [x for x in v['past'][p] if (' ' in x) == sep]
            for k in ('du', 'ihr', 'Sie'):
                v['imp'][k] = [x for x in v['imp'][k] if (' ' in x.replace(' Sie', '')) == sep]
        v['past']['3s'] = head['past']['3s'] or v['past']['3s']
        v['pp'] = head['pp'] or v['pp']
        for k in ('du', 'ihr'):
            v['imp'][k] = head['imp'][k] or v['imp'][k]
        return v
    v['past']['3s'] = v['past']['3s'] or head['past']['3s']
    v['pp'] = v['pp'] or head['pp']
    for k in ('du', 'ihr'):
        v['imp'][k] = v['imp'][k] or head['imp'][k]
    return v


def verb_kj2(r, kind):
    """Konjunktiv II по лицам и значения «в Konjunktiv II» записи dewikt или enwikt: {pres, senses}. Нужен глаголу,
    у которого своей записи нет, — möchten (Konjunktiv II у mögen). Значение — по помете: dewikt «im Konjunktiv
    Präteritum», enwikt «in subjunctive II»; senses — [(номер значения dewikt или None, глосса)]."""
    pres = {p: [] for p in PERSONS}
    for f in r.get('forms', []):
        t, x = set(f.get('tags') or []), (f.get('form') or '').strip()
        if 'subjunctive-ii' not in t or t & _NOT_FORM or t & {'perfect', 'pluperfect', 'future'} or not (s := _slot(t)):
            continue
        if kind == 'dewikt' and ('Flexion:' not in (f.get('source') or '') or 'active' not in t):
            continue
        ws = x.split()
        if ws and ws[0] in _PRONOUN:
            ws = ws[1:]
        if len(ws) == 1:
            _put(pres[s], ws[0])
    mark = 'Konjunktiv Präteritum' if kind == 'dewikt' else 'in subjunctive II'
    senses = [(sn.get('sense_index'), g) for sn in r.get('senses', []) if mark in ' '.join(sn.get('raw_tags') or [])
              for g in (sn.get('glosses') or [])[:1]]
    return {'pres': pres, 'senses': senses}


def _alts(x):
    """ruwikt: «backst/bäckst» → две формы, «back(e)» → back и backe."""
    out = []
    for a in re.split(r'[/,]', x):
        a = STRESS.sub('', a).strip()
        m = re.fullmatch(r'(.*)\((\w+)\)(.*)', a)
        for y in ([m.group(1) + m.group(3), m.group(1) + m.group(2) + m.group(3)] if m else [a]):
            _put(out, y.strip())
    return out


# ruwikt «Гл de»: формы без помет, по местам — ich, du, er, ihr, Präteritum, Partizip II, Konjunktiv II, Imperativ du, ihr
RUWIKT_VERB = ('1s', '2s', '3s', '2p', 'past', 'pp', 'k2', 'du', 'ihr')


def ruwikt_verb(r) -> Verb:
    fs = [f.get('form') or '' for f in r.get('forms', []) if not f.get('tags')]
    v = _verb()
    if len(fs) != len(RUWIKT_VERB):
        return v
    for k, x in zip(RUWIKT_VERB, fs):
        xs = _alts(x)
        if k in v['pres']:
            v['pres'][k] = xs
        elif k == 'past':
            v['past']['3s'] = xs
        elif k == 'pp':
            v[k] = xs
        elif k in v['imp']:
            v['imp'][k] = xs
    return v


def ltdict_verbs() -> dict[str, LtVerb]:
    """Глаголы словаря LanguageTool (german-pos-dict: Morphy + korrekturen.de) → {лемма: формы}.

    Теги: VER:2:SIN:PRÄ:SFT[:NEB], VER:IMP:SIN:NON, VER:PA2:SFT, VER:EIZ:SFT (aufzustehen), VER:MOD:…;
    SFT — слабый глагол. У отделяемого формы главного предложения в словаре не записаны, только NEB
    (aufstehst): делаем их перестановкой приставки, которую даёт EIZ (auf|zu|stehen) — «stehst auf».
    """
    import morfologik
    V = collections.defaultdict(lambda: {'p': collections.defaultdict(list), 'imp': collections.defaultdict(list),
                                         'pp': [], 'eiz': [], 'weak': set(), 'mod': False})
    for form, lemma, tag in morfologik.read(raw('ltdict-german.dict')):
        if not tag.startswith('VER') or not form[:1].islower():
            continue
        t = tag.split(':')
        v = V[lemma]
        v['mod'] |= 'MOD' in t
        v['weak'] |= set(t) & {'SFT', 'NON'}
        neb = 'n' if 'NEB' in t else ''
        i = 2 if t[1] in ('MOD', 'AUX') else 1
        if 'PRÄ' in t and t[i] in '123':
            _put(v['p'][t[i] + ('s' if t[i + 1] == 'SIN' else 'p') + neb], form)
        elif 'KJ2' in t and t[i] in '123' and not neb:
            _put(v['p']['kj2' + t[i] + ('s' if t[i + 1] == 'SIN' else 'p')], form)
        elif 'PRT' in t and t[i] in '123':
            _put(v['p']['past' + t[i] + ('s' if t[i + 1] == 'SIN' else 'p') + neb], form)
        elif 'PA2' in t:
            _put(v['pp'], form)
        elif 'IMP' in t:
            _put(v['imp']['du' if 'SIN' in t else 'ihr'], form)
        elif 'EIZ' in t:
            _put(v['eiz'], form)
    out: dict[str, LtVerb] = {}
    for lemma, v in V.items():
        sep = next((e[:e.find('zu', 1)] for e in v['eiz'] if e.find('zu', 1) > 0
                    and e[:e.find('zu', 1)] + e[e.find('zu', 1) + 2:] == lemma), None)
        # umfahren, übersetzen: и отделяемый (umgefahren), и нет (umfahren) — NEB-формы годятся обоим;
        # ab|bekommen → abbekommen без ge — это Partizip основы, не второй глагол
        base_pp = V[lemma[len(sep):]]['pp'] if sep and lemma[len(sep):] in V else []
        both = bool(sep) and any(not x.startswith(sep + 'ge') and x[len(sep):] not in base_pp for x in v['pp'])
        def main(k, v=v, sep=sep, both=both):  # значения этого шага цикла
            if not sep:
                return list(v['p'].get(k, []))
            neb = v['p'].get(k + 'n', [])
            return [x[len(sep):] + ' ' + sep for x in neb if x.startswith(sep)] + (neb if both else [])
        r: LtVerb = {**_verb(), 'sep': sep, 'both': both, 'weak': 'SFT' in v['weak'] and 'NON' not in v['weak'], 'mod': v['mod'],
                     'kj2': {p: list(v['p'].get('kj2' + p, [])) for p in PERSONS}}
        r['pres'] = {p: main(p) for p in PERSONS}
        r['past'], r['pp'] = {p: main('past' + p) for p in PERSONS}, v['pp']
        r['imp'] = {k: list(v['imp'].get(k, [])) for k in IMP}
        out[lemma] = r
    # у отделяемого Imperativ в словаре только у основного глагола: steh → steh auf
    for lemma, r in out.items():
        sep = r['sep']
        base = out.get(lemma[len(sep):]) if sep else None
        if sep and base and not any(r['imp'].values()):
            r['imp'] = {k: [x + ' ' + sep for x in xs] for k, xs in base['imp'].items()}
    return out
