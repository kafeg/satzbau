"""Курс (docs/course.md): модули course/NN-id.yaml — чтение для сборки, проверки и check_sources."""
import glob, os, re
from urllib.parse import unquote, urlparse

import yaml

from srcs import ROOT

KEYS = ['id', 'title', 'goal', 'items', 'opens', 'phrases', 'steps', 'read', 'dialog', 'sections']
# готовая фраза — элемент t:<id Tatoeba>: текст и прямой перевод человека (docs/course.md, «Файл модуля»)
PHRASE = {'id', 'de', 'ru'}
TABLES = ('letters', 'gloss', 'rules', 'phrases')
ALL_LETTERS = 'l:*'


def load():
    """[(номер из имени файла или None, имя файла, модуль)] по порядку файлов."""
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'course', '*.yaml'))):
        name = os.path.basename(p)
        m = re.fullmatch(r'(\d\d)-([a-z]+)\.yaml', name)
        out.append((int(m.group(1)) if m else None, name, yaml.safe_load(open(p, encoding='utf-8'))))
    return out


def items(module, letters):
    """Элементы модуля по порядку; 'l:*' — все буквы и сочетания алфавита в их порядке."""
    return [x for i in module['items'] for x in (letters if i == ALL_LETTERS else [i])]


def label(url):
    """«en.wikibooks · German/Level I/Wie heißt du» — подпись ссылки на экране."""
    p = urlparse(url)
    return f'{p.hostname.removesuffix(".org")} · {unquote(p.path.split("/wiki/", 1)[1]).replace("_", " ")}'


def refs(sources, xs):
    """Ссылки раздела или сцены для экрана: по странице одна, раздел — первый упомянутый."""
    out, seen = [], set()
    for x in xs:
        url = sources[x['src']]['url']
        if url not in seen:
            seen.add(url)
            out.append({'url': url, 'label': label(url), 'license': sources[x['src']]['license']})
    return out
