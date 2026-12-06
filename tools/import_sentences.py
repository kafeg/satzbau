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
import collections, glob, gzip, json, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import srcs  # noqa: E402
from tatoeba import annotate, links, load_words, relink, select, sentences  # noqa: E402

ROOT = srcs.ROOT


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
