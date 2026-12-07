#!/usr/bin/env python3
"""Записи носителей с Wikimedia Commons (docs/app.md, «Озвучка»): названия букв, слова курса, артикли.

  python3 -I tools/import_audio.py          отбор: evidence/audio.jsonl — файл, автор, лицензия на каждую запись
  python3 -I tools/import_audio.py fetch    скачать отобранное в data/raw/audio/ (с докачкой) и сжать в media/

Слово — файлы из его статей dewikt и enwikt, имя которых — сама лемма (`De-<лемма>[N].ogg`): так не берём запись
омофона. Лицензия — CC0, PD, CC BY, CC BY-SA. Из подходящих — диктор Jeuwre (один голос почти на весь курс), потом
без региональной метки. Буква — её название: `De-<буква>`, `De-<название>`, `Buchstabe <буква>`.
Нужны data/raw (tools/fetch.py) и сеть. Сжатие — ffmpeg: тишина по краям до 0,1 с, AAC 32 кбит/с моно.
"""
import hashlib, html, json, os, re, subprocess, sys, time, urllib.parse, urllib.request
from urllib.error import HTTPError, URLError

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import letters, media, srcs, wordfiles  # noqa: E402

RAW = srcs.raw('audio')
FILES = {'dewikt': 'dewikt.jsonl.gz', 'enwikt': 'kaikki-de.jsonl'}
API = 'https://commons.wikimedia.org/w/api.php'
UA = 'satzbau-audio/1 (+https://github.com/kafeg/satzbau)'
ARTICLES = ['der', 'die', 'das']
VOICE = 'Jeuwre'
REGION = re.compile(r'^De-(at|ch|AT|CH)-')


def get(url, tries=8):
    """GET с паузой по 429 и 5xx: Retry-After или растущая пауза."""
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return r.read()
        except HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or i == tries - 1:
                raise
            time.sleep(float(e.headers.get('Retry-After') or 0) or 5 * 2 ** i)
        except (URLError, TimeoutError):
            if i == tries - 1:
                raise
            time.sleep(5 * 2 ** i)
    raise RuntimeError(url)


def stem(name):
    return re.sub(r'\.(ogg|oga|wav|flac|mp3)$', '', name, flags=re.I).replace('_', ' ')


def named(name, text):
    """Имя файла — сама лемма: De-<лемма>, De-<лемма>2, De-<лемма> 2, De-<лемма>-2."""
    s = REGION.sub('De-', stem(name))
    return re.fullmatch(r'De-' + re.escape(text) + r'(?:[ -]?\d)?', s, re.I) is not None


def wikt(wanted):
    """Лемма → имена файлов записей из обоих Викисловарей."""
    out = {}
    for f in FILES.values():
        for r in srcs.jsonl(srcs.raw(f)):
            w = r.get('word')
            if w in wanted:
                xs = out.setdefault(w, [])
                for s in r.get('sounds', []):
                    a = s.get('audio')
                    if a and a.replace('_', ' ') not in xs:
                        xs.append(a.replace('_', ' '))
    return out


def info(names):
    """Имя файла → автор, лицензия, длительность (Commons API, по 50 файлов); нет файла — нет ключа."""
    out = {}
    names = sorted(set(names))
    for i in range(0, len(names), 50):
        q = {'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'size|extmetadata',
             'iiextmetadatafilter': 'LicenseShortName|Artist', 'titles': '|'.join('File:' + n for n in names[i:i + 50])}
        d = json.loads(get(API + '?' + urllib.parse.urlencode(q)))
        for p in d['query']['pages'].values():
            if 'imageinfo' not in p:
                continue
            ii = p['imageinfo'][0]
            meta = ii.get('extmetadata', {})
            artist = html.unescape(re.sub(r'<[^>]+>', '', meta.get('Artist', {}).get('value', ''))).strip()
            out[p['title'].removeprefix('File:')] = {'author': artist or ii.get('user', ''),
                                                     'license': meta.get('LicenseShortName', {}).get('value', ''),
                                                     'duration': round(ii.get('duration') or 0, 2)}
        time.sleep(1)
    return out


def best(files, meta):
    """Подходящая лицензия; Jeuwre, потом без региональной метки, потом короче имя."""
    ok = [f for f in files if f in meta and media.OK.match(meta[f]['license'])]
    ok.sort(key=lambda f: (meta[f]['author'].casefold() != VOICE.casefold(), REGION.match(f) is not None, len(f), f))
    return ok[0] if ok else None


def select():
    course = {w['lemma'] for w in wordfiles.course()}
    found = wikt(course | set(ARTICLES))
    cands = {w: [f for f in fs if named(f, w)] for w, fs in found.items()}
    glyphs = [r for r in letters.records() if r.get('glyph')]
    names = {r['id']: [f'De-{g}{n}.ogg' for g in {r['glyph'], r['glyph'].lower()} for n in ('', '2', ' 2')]
             + [f'De-{r["name"]}.ogg', f'Buchstabe {r["glyph"]}.ogg'] for r in glyphs}
    meta = info([f for fs in cands.values() for f in fs] + [f for fs in names.values() for f in fs])
    rows = []
    for r in glyphs:
        f = best(names[r['id']], meta)
        if f:
            rows.append({'pack': 'letters', 'key': r['id'], 'file': f, **meta[f]})
    # Wagen и wagen звучат одинаково, а файлы De-Wagen и De-wagen на macOS — один путь: одна запись на оба слова
    same = {}
    for w, fs in cands.items():
        same.setdefault(w.casefold(), []).extend(fs)
    for w in sorted(cands):
        f = best(same[w.casefold()], meta)
        if f:
            rows.append({'pack': 'words', 'key': w, 'file': f, **meta[f]})
    with open(media.EVIDENCE, 'w', encoding='utf-8') as out:
        for row in rows:
            out.write(json.dumps(row, ensure_ascii=False) + '\n')
    words = [x for x in rows if x['pack'] == 'words' and x['key'] in course]
    print(f'букв: {len(rows) - len(words) - sum(x["key"] in ARTICLES for x in rows)} из {len(glyphs)}, '
          f'слов курса: {len(words)} из {len(course)}, у {VOICE}: {sum(x["author"] == VOICE for x in words)}')
    print('без записи:', ', '.join(sorted(course - {x['key'] for x in words})))


def url(name):
    n = name.replace(' ', '_')
    h = hashlib.md5(n.encode()).hexdigest()
    return f'https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(n)}'


# тишина по краям — до 0,1 с: с обоих концов через разворот
TRIM = 'silenceremove=start_periods=1:start_silence=0.1:start_threshold=-60dB'
AF = f'{TRIM},areverse,{TRIM},areverse'


def fetch():
    os.makedirs(RAW, exist_ok=True)
    todo = media.rows()
    for i, row in enumerate(todo):
        src = os.path.join(RAW, row['file'])
        if not os.path.exists(src):
            try:
                body = get(url(row['file']))
            except HTTPError as e:
                if e.code != 404:
                    raise
                # имя на Commons записано иначе (регистр расширения): адрес даст сам Commons
                body = get('https://commons.wikimedia.org/wiki/Special:FilePath/' + urllib.parse.quote(row['file']))
            with open(src + '.part', 'wb') as f:
                f.write(body)
            os.replace(src + '.part', src)
            time.sleep(1)
        dst = media.path(row)
        if not os.path.exists(dst):
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-af', AF, '-ac', '1', '-ar', '24000',
                            '-c:a', 'aac_at', '-b:a', '32k', '-map_metadata', '-1', dst], check=True)
        if i % 100 == 0:
            print(f'{i + 1}/{len(todo)}', flush=True)
    keep = {os.path.abspath(media.path(r)) for r in todo}
    for d, _, fs in os.walk(media.MEDIA):
        for f in fs:
            if os.path.abspath(os.path.join(d, f)) not in keep:
                os.remove(os.path.join(d, f))
    print(f'записей: {len(todo)}, media/: {sum(os.path.getsize(media.path(r)) for r in todo) / 1e6:.1f} МБ')


if __name__ == '__main__':
    fetch() if sys.argv[1:] == ['fetch'] else select()
