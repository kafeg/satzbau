#!/usr/bin/env python3
"""Фразы Tatoeba для слов базы: отбор, перевод людей (ru, en), разметка spaCy.

Отбор: немецкая фраза с переводом хотя бы на один язык, 3–12 токенов; на каждую лемму базы —
до 20 самых простых (простота = худший ранг частотности среди слов фразы, потом длина). У глагола
20 фраз берутся по кругу между лицами Präsens (ich … sie) и «прочими» (Perfekt, инфинитив, Imperativ):
иначе все 20 — с er и ich. Глагол во фразе ищется по его формам из words/verbs, с приставкой в конце.
Пишет sentences/tatoeba/<NNN>.jsonl (шард = id // 100 000) и sentences/todo/ — фразы,
которым не хватает перевода на один из языков. Их переводит отдельная сессия в sentences/llm/;
отсюда переводы подмешиваются, если у Tatoeba нет своего.

  python3 -I tools/import_sentences.py            всё
  python3 -I tools/import_sentences.py --no-nlp   без разметки: только отбор (для замеров)
  python3 -I tools/import_sentences.py --relink   только заново привязать токены к записям слов
                                                  по готовой разметке в sentences/tatoeba (без spaCy)
"""
import bz2, collections, glob, gzip, json, os, re, sys, tarfile

import yaml

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon, srcs  # noqa: E402
from morph import SLOT, Morph, cell, has_form, verb_key  # noqa: E402
import morph as M  # noqa: E402
from clozes import FORM_AUX, participles  # noqa: E402

ROOT = srcs.ROOT
PER_WORD = 20
MIN_TOK, MAX_TOK = 3, 12
UNKNOWN = 60000
TOKEN = re.compile(r"[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*")


def sentences(name):
    out = {}
    with bz2.open(srcs.raw(name), 'rt', encoding='utf-8') as f:
        for line in f:
            i, _, text = line.rstrip('\n').split('\t', 2)
            out[int(i)] = text
    return out


def links(de, ru, en):
    """Немецкая фраза → наименьший id прямого перевода на ru и на en."""
    best = {'ru': {}, 'en': {}}
    with tarfile.open(srcs.raw('links.tar.bz2'), 'r:bz2') as t:
        for m in t:
            f = t.extractfile(m)
            if not f:
                continue
            for line in f:
                a, b = map(int, line.split(b'\t')[:2])
                if a not in de:
                    continue
                for lang, pool in (('ru', ru), ('en', en)):
                    if b in pool and (a not in best[lang] or b < best[lang][a]):
                        best[lang][a] = b
    return best


def load_words():
    by_lemma = collections.defaultdict(list)
    for p in glob.glob(os.path.join(ROOT, 'words', '*', '*.yaml')):
        for w in yaml.safe_load(open(p, encoding='utf-8')) or []:
            by_lemma[(w['lemma'], w['id'].split(':')[0])].append(w)
    return by_lemma


# токен разметки → префикс id и часть речи Викисловаря — из объявлений частей речи (lexicon.PARTS)
PARTS = lexicon.parts()


def part(upos, morph):
    return next((p.key for p in PARTS if p.takes(upos, str(morph))), None)


WIKT = {p.key: p.dump_pos() for p in PARTS}
PERSONS = srcs.PERSONS
PRONOUN = {'ich': '1s', 'du': '2s', 'er': '3s', 'es': '3s', 'man': '3s', 'wir': '1p', 'ihr': '2p'}


def verb_index(words):
    """Форма глагола (с приставкой в конце: «stehe auf») → [(запись, лицо или None)]: Präsens по лицам,
    Präteritum, Partizip II, Imperativ, инфинитив."""
    out = collections.defaultdict(list)
    for (lemma, p), ws in words.items():
        if p != 'v':
            continue
        for w in ws:
            forms = [(x, PERSONS[i]) for i, xs in enumerate(w['pres']) for x in xs]
            forms += [(x, None) for x in [*(y for xs in w['past'] for y in xs), *w['pp']]] + [(x, None) for xs in w['imp'][:2] for x in xs]
            forms.append((lemma, None))
            for x, slot in forms:
                if (w, slot) not in out[x]:
                    out[x].append((w, slot))
    return out


def surface_verbs(toks, index):
    """Глаголы фразы по простой токенизации: {id записи: (запись, лицо или None)}. Отделяемый — форма
    и приставка в конце фразы; лицо — единственное у формы или по местоимению рядом с глаголом
    (Ihr fahrt, Fahrt ihr): «ihr» где-то во фразе — чаще «ей», чем «вы» (Maria kauft ihr ein Buch)."""
    low = [t if i else t[0].lower() + t[1:] for i, t in enumerate(toks)]
    out = {}
    for i, t in enumerate(low):
        near = [toks[j] for j in (i - 1, i + 1) if 0 <= j < len(toks)]
        pron = {PRONOUN[x.lower()] for x in near if x.lower() in PRONOUN}
        # Sie рядом — 3 л. мн. ч. и у «вы», и у «они»: форма та же
        if 'Sie' in near:
            pron.add('3p')
        # приставка отделяемого в главном предложении — в конце фразы: «Ich stehe um sieben auf»
        keys = [t] + ([f'{t} {low[-1]}'] if i < len(low) - 1 else [])
        for k in keys:
            hits = index.get(k, ())
            for w, _ in hits:
                slots = {sl for x, sl in hits if x is w and sl}
                slot = next(iter(slots)) if len(slots) == 1 else next(iter(slots & pron), None) if len(slots & pron) == 1 else None
                if w['id'] not in out or slot:
                    out[w['id']] = (w, slot)
    return out


def select(de, tr, forms, ranks, words):
    """Кандидаты по простой токенизации: какие леммы базы в них есть и насколько фраза проста."""
    lemma_pos = {lp for lp in words if lp[1] != 'v'}
    index = verb_index(words)
    per = collections.defaultdict(list)
    verbs = collections.defaultdict(lambda: collections.defaultdict(list))
    for sid, text in de.items():
        if sid not in tr['ru'] and sid not in tr['en']:
            continue
        toks = TOKEN.findall(text)
        if not MIN_TOK <= len(toks) <= MAX_TOK:
            continue
        hard, hits = 0, set()
        for t in toks:
            cands = forms.get(t) or forms.get(t.lower()) or forms.get(t.capitalize()) or []
            r = min((ranks.get(l.lower(), UNKNOWN) for l, _ in cands), default=UNKNOWN)
            hard = max(hard, r)
            for l, pos in cands:
                hits |= {(l, k) for k, ps in WIKT.items() if pos in ps and (l, k) in lemma_pos}
        for key in hits:
            per[key].append((hard, len(toks), sid))
        aux = {FORM_AUX[t] for t in toks if t in FORM_AUX}
        for w, slot in surface_verbs(toks, index).values():
            verbs[(w['lemma'], 'v')][slot].append((hard, len(toks), sid))
            # своя очередь Perfekt: Partizip II и форма haben или sein из aux глагола (точно — clozes.perfekt при сборке)
            if aux & set(w.get('aux') or ()) and set(participles(w)) & set(toks):
                verbs[(w['lemma'], 'v')]['perf'].append((hard, len(toks), sid))
            per[(w['lemma'], 'v')].append((hard, len(toks), sid))
    chosen = set()
    for key, xs in per.items():
        if key[1] != 'v':
            chosen |= {sid for _, _, sid in sorted(xs)[:PER_WORD]}
    for by in verbs.values():
        chosen |= round_robin(by)
    return chosen, per


def round_robin(by):
    """До PER_WORD фраз глагола: по кругу между лицами, Perfekt и «прочими», в каждом — самые простые."""
    queues = [sorted(set(xs)) for _, xs in sorted(by.items(), key=lambda kv: (kv[0] is None, kv[0] or ''))]
    out, i = [], 0
    while len(out) < PER_WORD and any(queues):
        q = queues[i % len(queues)]
        while q and q[0][2] in out:
            q.pop(0)
        if q:
            out.append(q.pop(0)[2])
        i += 1
    return set(out)


GENDER = {'Masc': 'm', 'Fem': 'f', 'Neut': 'n'}


def bare(x):
    return re.sub(r'(ся|сь)$', '', srcs.norm(x))


def names(x, t, lang):
    """Слово перевода t — форма перевода x. По-русски — та же основа (без -ся и двух последних букв) и не длиннее x
    больше чем на три буквы: «матери» ~ «мать», «двигайся» ~ «двигаться», но «который» не «кот». По-английски — слово
    целиком или с правильным окончанием (-s, -es, -d, -ed, -ing; move → moving): «couldn't» не «court»."""
    if lang != 'ru':
        return t in {x + e for e in ('', 's', 'es', 'd', 'ed', 'ing')} or (x.endswith('e') and t == x[:-1] + 'ing')
    x, t = bare(x), bare(t)
    return t.startswith(x[:max(3, len(x) - 2)]) and len(t) <= len(x) + 3


def in_translation(w, tr, lang):
    """Есть ли в человеческом переводе фразы на lang перевод этой записи (names)."""
    words = set(re.findall(r'\w+', tr.lower().replace('ё', 'е')))
    return any(any(names(srcs.norm(x), t, lang) for t in words) for x in srcs.ru_items(w.get(lang) or '') if ' ' not in x)


def link(cands, text, morph, tr):
    """Запись слова для токена: на неё указывают род, форма множественного, перевод фразы; иначе '?'.

    tr — человеческие переводы фразы {язык: текст}. Языки проверяются по очереди, русский первым:
    английская глосса склеивает омонимы (Bus «автобус» и Bus «магистраль» — оба bus), русская — нет.
    """
    if len(cands) < 2:
        return cands[0]['id'] if cands else None
    g = GENDER.get(morph.get('Gender')[0]) if morph.get('Gender') else None
    # род токена различает только записи с родом: у прилагательного он от существительного
    xs = [w for w in cands if g in w.get('gender', [])] if g and any('gender' in w for w in cands) else cands
    if 'Plur' in morph.get('Number') and len(xs) > 1:
        xs = [w for w in xs if text in w.get('plural', [])] or xs
    for lang in ('ru', 'en'):
        if len(xs) > 1 and tr.get(lang):
            xs = [w for w in xs if in_translation(w, tr[lang], lang)] or xs
    return xs[0]['id'] if len(xs) == 1 else '?'


def candidates(text, lemma, p, words, forms, index=None, morph='', tr=None):
    if p == 'v' and index is not None:
        return verb_candidates(text, lemma, index, morph)
    if p != 'n':
        # кроме существительного, слово с заглавной — только в начале фразы: «Schön für dich.»
        text, lemma = text[:1].lower() + text[1:], lemma[:1].lower() + lemma[1:]
    hit = words.get((lemma, p)) or words.get((text, p))
    if hit:
        return hit
    ws = [w for l, lp in forms.get(text, []) if lp in WIKT[p] for w in words.get((l, p), [])]
    return by_form(ws, text, p, words, forms, Morph(str(morph)), tr or {}) if p == 'n' else ws


def by_form(ws, text, p, words, forms, morph, tr):
    """Существительное, найденное только по форме: форма бывает и у слова вне базы (Herde — старый дательный у Herd
    и die Herde; Rauchen — у Rauch и das Rauchen). Токен в ед. ч. с родом — запись того же рода; без рода (мн. ч.), если
    форма есть у слова вне базы, — только множественное записи (Landsleute у Landsmann) или когда перевод людей называет
    запись; иначе токен ничей."""
    g = GENDER.get(morph.get('Gender')[0]) if morph.get('Gender') and morph.get('Number') == ['Sing'] else None
    if g:
        return [w for w in ws if g in w.get('gender', [])]
    if any(lp in WIKT[p] and (l, p) not in words for l, lp in forms.get(text, [])):
        return [w for w in ws if text in w.get('plural', []) or any(in_translation(w, tr[x], x) for x in ('ru', 'en') if tr.get(x))]
    return ws


def verb_candidates(key, lemma, index, morph=''):
    """Записи глаголов с этой формой в клетке разметки (gefällt в Präsens — gefallen, Partizip — fällen);
    лемма разметки (у отделяемого — с приставкой) только сужает: spaCy ошибается (fährst → fähren)."""
    ws = []
    for w, _ in index.get(key, ()):
        if w not in ws:
            ws.append(w)
    f = field(morph)
    ws = [w for w in ws if has_form(w, key, f)] or ws
    return [w for w in ws if w['lemma'] == lemma] or ws


def field(morph):
    """Клетка для выбора записи: Imperativ — любой из du и ihr (число у spaCy ненадёжно)."""
    f = cell(morph)
    return 'imp' if f in ('du', 'ihr') else f


def same_form(cands, key, morph):
    """У омонимов одна и та же форма в этой клетке (können «мочь» и «уметь»): спряжению важна только форма —
    берём запись курса, если она одна. Разные формы (hing и hängte) — решает только перевод."""
    f = field(morph)
    if f is None or not all(has_form(w, key, f) for w in cands):
        return None
    course = [w for w in cands if w.get('level')]
    return course[0]['id'] if len(course) == 1 else None


def link_any(p, key, lemma, text, morph, words, forms, index, human):
    """Запись слова для токена: у глагола — по форме (verb_candidates), дальше общий link и same_form."""
    if not p:
        return None
    cands = candidates(key, lemma, p, words, forms, index, morph, human)
    ref = link(cands, text, Morph(morph), human)
    if ref == '?' and p == 'v':
        ref = same_form(cands, key, morph) or '?'
    return ref


SUBJECT = {'ich': ('1', 'Sing'), 'du': ('2', 'Sing'), 'wir': ('1', 'Plur'), 'ihr': ('2', 'Plur')}


def agree(t, key, index):
    """Лицо глагола по подлежащему-местоимению: spaCy путает «kommt ihr» с 3 л. ед. ч. (28 % глаголов при ihr)
    и «Kommt ihr nicht?» с Imperativ. Правим, только если у формы по таблицам words/verbs есть это лицо."""
    sb = next((c.text.lower() for c in t.children if c.dep_ == 'sb' and c.pos_ == 'PRON'), None)
    if sb not in SUBJECT:
        return None
    slot = SLOT[SUBJECT[sb]]
    if not any(sl == slot for _, sl in index.get(key, ())):
        return None
    m = Morph(str(t.morph))
    if m.get('Person') == [SUBJECT[sb][0]] and m.get('Number') == [SUBJECT[sb][1]] and m.get('Mood') == ['Ind']:
        return None
    m = {k: v for k, v in dict.items(m)}
    m.update(Mood='Ind', Number=SUBJECT[sb][1], Person=SUBJECT[sb][0], Tense='Pres', VerbForm='Fin')
    return '|'.join(f'{k}={v}' for k, v in sorted(m.items()))


def particle(lemma, text, words, rest=()):
    """Приставка отделяемого по лемме токена — как её записала разметка (annotate: приставка + лемма):
    aufstehen у «stehe» → auf (morph.particle); лемма глагола вне списка (nachlassen у «lässt … nach») —
    по другому токену фразы, с которого лемма начинается (zustande … kommt)."""
    p = next((p for w in words.get((lemma, 'v'), ()) if (p := M.particle(w, text))), None)
    if p or (lemma, 'v') in words:
        return p
    low = lemma.lower()
    return next((t for t in (x.lower() for x in rest) if low.startswith(t) and not text.lower().startswith(t)), None)


def relink(words, forms):
    """Новые ссылки токенов по готовой разметке: меняется только последнее поле токена."""
    index = verb_index(words)
    changed = collections.Counter()
    for p in sorted(glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl'))):
        out = []
        for line in open(p, encoding='utf-8'):
            s = json.loads(line)
            human = {lang: s[lang] for lang in ('ru', 'en') if str(s.get(f'{lang}_by', '')).startswith('tatoeba:')}
            for i, t in enumerate(s['tok']):
                text, lemma, upos, morph, ref = t
                q = part(upos, morph)
                key = verb_key(text, i, particle(lemma, text, words, [x[0] for j, x in enumerate(s['tok']) if j != i])) if q == 'v' else text
                new = link_any(q, key, lemma, text, morph, words, forms, index, human)
                if new != ref:
                    changed[(ref == '?', new == '?')] += 1
                    t[4] = new
            out.append(s)
        with open(p, 'w', encoding='utf-8') as f:
            for s in out:
                f.write(json.dumps(s, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'ссылок изменено: {sum(changed.values())}; ? → запись: {changed[(True, False)]}, '
          f'запись → ?: {changed[(False, True)]}, запись → другая: {changed[(False, False)]}')


def annotate(de, ids, words, forms, human):
    import spacy  # pyright: ignore[reportMissingImports] -- в CI только PyYAML: spaCy ставит tools/requirements.txt
    nlp = spacy.load('de_dep_news_trf')
    index = verb_index(words)
    out = {}
    order = sorted(ids)
    for n, (sid, doc) in enumerate(zip(order, nlp.pipe((de[i] for i in order), batch_size=64))):
        toks = []
        for j, t in enumerate(x for x in doc if not x.is_space):
            p = part(t.pos_, t.morph)
            lemma, key, morph = t.lemma_, t.text, str(t.morph)
            if p == 'v':
                # отделяемая приставка (svp) — часть формы и леммы: «stehe … auf» → aufstehen;
                # лемма — по форме из words/verbs, если форма одной леммы (spaCy: fährst → fähren)
                prt = next((c.text.lower() for c in t.children if c.dep_ == 'svp'), None)
                key = verb_key(t.text, j, prt)
                morph = agree(t, key, index) or morph
                cands = verb_candidates(key, (prt or '') + t.lemma_, index, morph)
                if cands and len({w['lemma'] for w in cands}) == 1:
                    lemma = cands[0]['lemma']
                elif prt:
                    lemma = prt + t.lemma_
            ref = link_any(p, key, lemma, t.text, morph, words, forms, index, human(sid))
            toks.append([t.text, lemma, t.pos_, morph, ref])
        out[sid] = toks
        if n % 2000 == 0:
            print(f'  разметка: {n}/{len(order)}', flush=True)
    return out


def main():
    nlp = '--no-nlp' not in sys.argv
    with gzip.open(os.path.join(srcs.WORK, 'forms.json.gz'), 'rt', encoding='utf-8') as f:
        forms = json.load(f)
    with gzip.open(os.path.join(srcs.WORK, 'ranks.json.gz'), 'rt', encoding='utf-8') as f:
        ranks = json.load(f)
    words = load_words()
    if '--relink' in sys.argv:
        return relink(words, forms)
    de, ru, en = sentences('deu_sentences.tsv.bz2'), sentences('rus_sentences.tsv.bz2'), sentences('eng_sentences.tsv.bz2')
    print(f'Tatoeba: de {len(de)}, ru {len(ru)}, en {len(en)}', flush=True)
    tr = links(de, ru, en)
    print(f'с переводом: ru {len(tr["ru"])}, en {len(tr["en"])}', flush=True)
    chosen, per = select(de, tr, forms, ranks, words)
    covered = sum(1 for k in words if per.get(k))
    print(f'отобрано фраз: {len(chosen)}; лемм базы с фразами: {covered} из {len(words)}', flush=True)
    if not nlp:
        return
    def human(sid):
        return {lang: pool[tr[lang][sid]] for lang, pool in (('ru', ru), ('en', en)) if sid in tr[lang]}
    tok = annotate(de, chosen, words, forms, human)
    llm = {}
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'llm', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            x = json.loads(line)
            llm[x['id']] = x
    out = collections.defaultdict(list)
    todo = []
    for sid in sorted(chosen):
        s = {'id': f't:{sid}', 'de': de[sid]}
        for lang, pool in (('ru', ru), ('en', en)):
            if sid in tr[lang]:
                s[lang], s[f'{lang}_by'] = pool[tr[lang][sid]], f'tatoeba:{tr[lang][sid]}'
            elif lang in llm.get(s['id'], {}):
                s[lang], s[f'{lang}_by'] = llm[s['id']][lang], llm[s['id']][f'{lang}_by']
        s['tok'] = tok[sid]
        out[f'{sid // 100000:03d}'].append(s)
        if 'ru' not in s or 'en' not in s:
            todo.append({k: s[k] for k in ('id', 'de', 'ru', 'en') if k in s})
    d = os.path.join(ROOT, 'sentences', 'tatoeba')
    os.makedirs(d, exist_ok=True)
    for p in glob.glob(os.path.join(d, '*.jsonl')):
        os.remove(p)
    for shard, xs in out.items():
        with open(os.path.join(d, f'{shard}.jsonl'), 'w', encoding='utf-8') as f:
            for s in xs:
                f.write(json.dumps(s, ensure_ascii=False, separators=(',', ':')) + '\n')
    t = os.path.join(ROOT, 'sentences', 'todo')
    os.makedirs(t, exist_ok=True)
    # только свои пачки NNN.jsonl: examples.jsonl и прочее в todo/ — задания других импортов
    for p in glob.glob(os.path.join(t, '[0-9][0-9][0-9].jsonl')):
        os.remove(p)
    for i in range(0, len(todo), 500):
        with open(os.path.join(t, f'{i // 500:03d}.jsonl'), 'w', encoding='utf-8') as f:
            for s in todo[i:i + 500]:
                f.write(json.dumps(s, ensure_ascii=False) + '\n')
    print(f'записано фраз: {len(chosen)}; без одного из переводов: {len(todo)}')


if __name__ == '__main__':
    main()
