#!/usr/bin/env python3
"""Источники правил говорят то, на что ссылаются: открыть страницу, найти раздел, найти строку.

  python3 -I tools/check_sources.py      нужна сеть; в CI не входит, запускать при правке rules/, letters/, cells/, numbers/ и course/

Реплики диалогов курса: без id — дословно в разделе первого источника сцены; с id Tatoeba — та же фраза и тот же
перевод человека по data/raw (tools/fetch.py; без data/raw — пропуск с предупреждением).

Берёт вики-текст страницы (action=raw): раздел — от заголовка `at` (с шаблонами {{…}} или без)
до следующего заголовка того же или более высокого уровня, `at: ''` — вводная часть до первого заголовка; строка
`find` должна быть в нём дословно.
"""
import glob, os, re, sys, urllib.parse, urllib.request

import yaml

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import course, srcs, tatoeba  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEAD = re.compile(r'^(=+)\s*(.*?)\s*\1\s*$', re.M)


def raw(url):
    p = urllib.parse.urlparse(url)
    title = urllib.parse.unquote(p.path.split('/wiki/', 1)[1])
    q = urllib.parse.urlencode({'title': title, 'action': 'raw'})
    req = urllib.request.Request(f'{p.scheme}://{p.netloc}/w/index.php?{q}', headers={'User-Agent': 'satzbau-check-sources/1'})
    return urllib.request.urlopen(req, timeout=30).read().decode('utf-8')


def section(text, at):
    hs = list(HEAD.finditer(text))
    # пустой раздел — вводная часть статьи, до первого заголовка
    if at == '':
        return text[:hs[0].start()] if hs else text
    for i, h in enumerate(hs):
        if at in (h.group(2), re.sub(r'\{\{[^}]*\}\}', '', h.group(2)).strip()):
            end = next((x.start() for x in hs[i + 1:] if len(x.group(1)) <= len(h.group(1))), len(text))
            return text[h.end():end]
    return None


def main():
    sources = yaml.safe_load(open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8'))
    pages, bad, n = {}, [], 0

    def page(url):
        if url not in pages:
            pages[url] = raw(url)
        return pages[url]

    def find(where, x, text=None):
        sec = section(page(sources[x['src']]['url']), x['at'])
        want = x['find'] if text is None else text
        if sec is None:
            bad.append(f'{where}: {x["src"]} — нет раздела «{x["at"]}»')
        elif want not in sec:
            bad.append(f'{where}: {x["src"]} — в разделе «{x["at"]}» нет «{want}»')

    # правила (rules/), записи алфавита (letters/), клетки (cells/) и ступени чисел (numbers/) ссылаются на один список источников
    for path in sorted(glob.glob(os.path.join(ROOT, 'rules', '*.yaml')) + glob.glob(os.path.join(ROOT, 'letters', '*.yaml'))
                         + glob.glob(os.path.join(ROOT, 'cells', '*.yaml')) + glob.glob(os.path.join(ROOT, 'numbers', '*.yaml'))):
        if path.endswith('sources.yaml'):
            continue
        for r in yaml.safe_load(open(path, encoding='utf-8')):
            for s in r.get('sources', []):
                n += 1
                url = sources[s['src']]['url']
                sec = section(page(url), s['at'])
                if sec is None:
                    bad.append(f'{r["id"]}: {s["src"]} — нет раздела «{s["at"]}»')
                elif s['find'] not in sec:
                    bad.append(f'{r["id"]}: {s["src"]} — в разделе «{s["at"]}» нет «{s["find"]}»')
    lines = []
    for _, name, m in course.load():
        for sc in m['dialog']:
            for x in sc.get('sources', []):
                n += 1
                find(f'{name} {sc["title"]}', x)
            for ln in sc['lines']:
                n += 1
                if 'id' in ln:
                    lines.append((name, ln))
                else:
                    find(f'{name} {sc["title"]}', sc['sources'][0], ln['de'])
        for sec in m['sections']:
            for x in sec['sources']:
                n += 1
                find(f'{name} {sec["id"]}', x)
        # готовая фраза — как реплика Tatoeba: тот же текст, прямой перевод
        n += len(m['phrases'])
        lines += [(name, p) for p in m['phrases']]
    bad += tatoeba_lines(lines)
    print(f'ссылок проверено: {n}, страниц: {len(pages)}')
    for b in bad:
        print('  ' + b)
    sys.exit(1 if bad else 0)


def tatoeba_lines(lines):
    """Реплика с id Tatoeba и готовая фраза: та же немецкая фраза, перевод — прямой перевод человека на русский."""
    if not lines:
        return []
    if not os.path.exists(srcs.raw('links.tar.bz2')):
        print(f'  предупреждение: нет data/raw — реплики Tatoeba ({len(lines)}) не сверены')
        return []
    ids = {int(ln['id'][2:]) for _, ln in lines}
    de, ru = tatoeba.sentences('deu_sentences.tsv.bz2'), tatoeba.sentences('rus_sentences.tsv.bz2')
    pairs = tatoeba.pairs(ids)
    bad = []
    for name, ln in lines:
        i = int(ln['id'][2:])
        if de.get(i) != ln['de']:
            bad.append(f'{name}: {ln["id"]} — в Tatoeba «{de.get(i)}», у нас «{ln["de"]}»')
        elif ln['ru'] not in {ru[b] for b in pairs.get(i, ()) if b in ru}:
            bad.append(f'{name}: {ln["id"]} — «{ln["ru"]}» не перевод этой фразы в Tatoeba')
    return bad


if __name__ == '__main__':
    main()
