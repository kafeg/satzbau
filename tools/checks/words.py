"""Общее для проверки слов любой части речи: файлы, выписки, голоса источников, формат решений, переводы."""
import collections, glob, json, os, re
from typing import Any

import yaml

import srcs
from srcs import ROOT

LEVELS = {'A1', 'A2', 'B1', None}
WIKT = ('dewikt', 'enwikt', 'ruwikt')
# запись слова — элемент words/<pos>/*.yaml: id, lemma, поля-факты части речи (spec.KEYS), ru, en, freq, level, decided, skip
Word = dict[str, Any]
# строка выписки — evidence/<pos>.jsonl: lemma, rank, corpus…; по источнику (dewikt, enwikt…) — список его записей (lexicon.Extract)
Evidence = dict[str, Any]


def load_words(pos: str) -> list[Word]:
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'words', pos, '*.yaml'))):
        out += yaml.safe_load(open(p, encoding='utf-8')) or []
    return out


def load_evidence(name: str) -> dict[str, Evidence]:
    path = os.path.join(ROOT, 'evidence', f'{name}.jsonl')
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        return {e['lemma']: e for e in map(json.loads, f)}


def votes(ev: Evidence, field: str, value, sources) -> int:
    return sum(any(value in e.get(field, []) for e in ev.get(src, [])) for src in sources)


def speaks(ev: Evidence, field: str, sources) -> int:
    """Сколько источников вообще что-то говорят об этом поле у леммы."""
    return sum(any(e.get(field) for e in ev.get(src, [])) for src in sources)


def proof(ev: Evidence, field: str, value, w: Word, err, warn, first, sources, name=None):
    """Первое значение — минимум два голоса, остальные — один; один голос при молчании остальных — предупреждение."""
    name = name or field
    v = votes(ev, field, value, sources)
    if v >= (2 if first else 1):
        return
    if v == 1 and speaks(ev, field, sources) == 1:
        warn(f'{name}-single', w, f'{value}: только один источник, остальные о слове молчат')
    else:
        err(f'{name}-disagree' if v else f'{name}-none', w,
            f'{value}: подтверждён {v} из {speaks(ev, field, sources)} источников, которые знают слово')


def own_dewikt(w: Word, ev: Evidence):
    """Запись dewikt, из которой взята эта запись слова: n:Bank — первая, n:Bank:2 — вторая."""
    parts = w['id'].split(':')
    i = int(parts[2]) - 1 if len(parts) > 2 else 0
    de = ev.get('dewikt', [])
    return de[i] if i < len(de) else None


def corpus_first(xs, corpus, other):
    """Основная форма по корпусу (FrequencyWords, выписка corpus — только однозначные формы): чаще любой другой в 5 раз
    и не меньше 20 раз (fragst 5723 — frägst 14). Нет счёта у формы (омоним) или форма есть ещё в другой клетке слова
    (other: лемма и формы других клеток — Kilo, fischt у du и ihr, Karnevals у Genitiv) — корпус их не различает,
    тогда никакая."""
    if not corpus or len(xs) < 2 or any(x not in corpus or x in other for x in xs):
        return None
    (n, x), (m, _) = sorted(((corpus.get(x, 0), x) for x in xs), reverse=True)[:2]
    return x if n >= 20 and n >= 5 * m else None


def marked(ev, de, field):
    """Помеченные формы клетки (plural; у глагола 1s…3p, past): {форма: причина} — своя запись dewikt и записи-формы enwikt
    (srcs.dewikt_marks, srcs.enwikt_marks); у gender — региональный род (srcs.dewikt_gender_marks). Без decided в запись не
    идут."""
    if field == 'gender':
        return (de or {}).get('gender_marks') or {}
    return {**(ev.get('enwikt_marks') or {}).get(field, {}), **((de or {}).get('marks') or {})}


def main_first(xs, de, others, seen, votes=None, corpus=None, other=()):
    """Основная форма — первой (docs/data-model.md, «Основная форма»), правило одно для всех полей:
    0. корпус её явно предпочитает (corpus_first);
    1. во фразах Tatoeba от двух раз и чаще других (если votes дан — только среди значений с двумя голосами:
       «er ist verhaftet», Zustandspassiv, не должен поднять sein из одного источника);
    2. больше голосов (если votes дан: у глагола четыре источника, у LanguageTool и ruwikt порядок —
       алфавит и шаблон, поэтому важно, сколько их, а не кто первым);
    3. больше источников ставят её первой: de — значения записи dewikt, others — по источнику списки
       значений его записей;
    4. порядок dewikt."""
    def firsts(x):
        return (de[:1] == [x]) + sum(any(e[:1] == [x] for e in es) for es in others)
    def phrases(x):
        n = seen.get(x, 0)
        return n if n >= 2 and (votes is None or votes(x) >= 2) else 0
    top = corpus_first(xs, corpus, other)
    return sorted(xs, key=lambda x: (x != top, -phrases(x), -(votes(x) if votes else 0), -firsts(x),
                                     de.index(x) if x in de else len(de)))


def check_word(w: Word, ev: Evidence | None, spec, err, warn, seen=None):
    """Одна проверка слова любой части речи: формат, выписка, поля по таблице spec.VOICES, порядок первой
    формы, свои правила части речи, переводы, частотность. spec — модуль части речи (checks/nouns.py …):
    KEY, KEYS, OPT, VOICES («поле → источники»), shape, values, empty, order, own."""
    if not check_head(w, spec.KEYS, spec.OPT, spec.KEY, err) or not spec.shape(w, err):
        return
    if ev is None:
        err('evidence', w, 'нет выписки из источников')
        return
    vals = spec.values(w)
    for field, sources in spec.VOICES.items():
        if field not in vals or field in w['decided']:
            continue
        xs = vals[field]
        if not xs:
            spec.empty(w, ev, field, err, warn)
            continue
        for i, x in enumerate(xs):
            proof(ev, field, x, w, err, warn, i == 0, sources)
        if seen is not None and len(xs) > 1:
            want = spec.order(w, ev, field, xs, seen)
            if want is not None and want != xs:
                err(f'{field}-order', w, f'основная форма первой: {want} (docs/data-model.md, «Основная форма»)')
    check_marked(w, ev, spec, vals, err)
    spec.own(w, ev, err, warn)
    check_translations(w, ev, err)
    check_freq(w, ev, err)


def check_marked(w, ev, spec, vals, err):
    """Форма с пометой (другое значение, региональная, устаревшая) — только с decided клетки."""
    de = own_dewikt(w, ev)
    for cell in spec.MARKED:
        if cell in w['decided']:
            continue
        m = marked(ev, de, cell)
        for x in vals.get(cell) or []:
            if x in m:
                err('form-marked', w, f'{cell} {x}: {m[x]} — без decided в запись не идёт (docs/data-model.md, «Пометы форм»)')


def check_head(w, keys, opt, pos, err):
    """Поля, id, уровень, причины решений. Ложь — запись дальше не проверять."""
    if missing := [k for k in keys if k not in w]:
        err('schema', w, f'нет полей {missing}')
        return False
    if extra := set(w) - set(keys) - opt:
        err('schema', w, f'лишние поля {sorted(extra)}')
    if not w['id'].startswith(f'{pos}:') or w['id'].split(':')[1] != w['lemma'] or not \
            (len(w['id'].split(':')) == 2 or w['id'].split(':')[2].isdigit()):
        err('schema', w, f'id не по формату {pos}:<лемма>[:n]')
    if w['level'] not in LEVELS:
        err('schema', w, f'уровень {w["level"]}')
    for k in ('decided', 'skip'):
        if not isinstance(w[k], dict) or any(not isinstance(v, str) or not v.strip() for v in w[k].values()):
            err('schema', w, f'{k}: у каждой записи нужна причина')
    return True


def pool(ev, lang):
    """Все переводы леммы на lang по выписке: dewikt по записям, ruwikt и FreeDict (ru), глоссы enwikt (en)."""
    out = set()
    for e in ev.get('dewikt', []):
        out |= {srcs.norm(y) for v in e[lang].values() for x in v for y in srcs.ru_items(x)}
    if lang == 'ru':
        out |= {srcs.norm(x) for e in ev.get('ruwikt', []) for x in e.get('ru', [])}
        out |= {srcs.norm(x) for x in ev.get('freedict', [])}
    else:
        out |= {srcs.norm(x) for e in ev.get('enwikt', []) for g in e.get('en', []) for x in srcs.ru_items(g)}
    # в записи перевод без помет ruwikt (srcs.strip_labels): «разг. папа» подтверждает «папа»
    return out | {srcs.norm(y) for x in out if (y := srcs.strip_labels(x))}


def check_translations(w, ev, err):
    # перевод — вопрос «Слов»: немецкое в нём выдало бы ответ («жалеть (es tut mir leid)»)
    if w['level'] and re.search('[A-Za-zÄÖÜäöüß]', w.get('ru') or ''):
        err('ru-latin', w, f'латиница в переводе: {w["ru"]}')
    for lang in ('ru', 'en'):
        if lang in w['decided']:
            continue
        if not w[lang]:
            if w['level']:
                err(f'{lang}-none', w, 'нет перевода у слова с уровнем')
            continue
        known = pool(ev, lang)
        bad = [x for x in srcs.ru_items(w[lang]) if srcs.norm(x) not in known]
        if bad or not srcs.ru_items(w[lang]):
            err(f'{lang}-proof', w, f'нет в словарях: {bad or w[lang]}')


def check_freq(w, ev, err):
    if w['freq'] != srcs.bucket(ev.get('rank')):
        err('freq', w, f'{w["freq"]} ≠ {srcs.bucket(ev.get("rank"))} по рангу {ev.get("rank")}')


# различающий перевод: у слов курса одного уровня и одной части речи первый перевод разный (docs/data-model.md,
# «Глагол: перевод»); строго пока у глаголов A1 и A2, у остальных — предупреждение
DISTINCT = {'verbs': {'A1', 'A2'}}


def first_ru(w):
    """Первый перевод записи, как его видит ученик: до первой запятой, вместе со скобками."""
    return srcs.norm(re.sub(r'\s+', ' ', (w.get('ru') or '').split(',')[0]))


def check_distinct(name, ws, err, warn):
    groups = collections.defaultdict(list)
    for w in ws:
        if w.get('level') and w.get('ru') and 'ru_same' not in w['decided']:
            groups[(w['level'], first_ru(w))].append(w)
    for (lv, r), g in groups.items():
        for w in g if len(g) > 1 else ():
            other = ', '.join(x['id'] for x in g if x is not w)
            (err if lv in DISTINCT.get(name, ()) else warn)('ru-same', w, f'первый перевод «{r}» — как у {other} ({lv})')
