"""Глаголы: каждая форма подтверждена источниками по выпискам evidence/verbs.jsonl или `decided`.

Поля форм в выписке плоские: 1s…3p (Präsens по лицам), past (3 л. ед. ч.), pp, aux, du, ihr, Sie (Imperativ).
В записи слова: pres — шесть списков (ich, du, er, wir, ihr, sie), imp — три (du, ihr, Sie); первое
значение каждого списка — основное (docs/data-model.md, «Глагол»).
"""
import collections, glob, json, os

from srcs import IMP, PERSONS, ROOT
from checks import words

VERB_KEYS = ['id', 'lemma', 'pres', 'past', 'pp', 'aux', 'sep', 'imp', 'ru', 'en', 'freq', 'level', 'decided', 'skip']
VERB_OPT = {'sense'}
# голоса о формах: три Викисловаря и словарь LanguageTool (Morphy) — он вне Викисловаря
FORM_SOURCES = ('dewikt', 'enwikt', 'ruwikt', 'ltdict')
# у кого порядок значений что-то значит: у LanguageTool и ruwikt он алфавитный или по шаблону
ORDER_SOURCES = ('dewikt', 'enwikt')
AUX_SOURCES = ('dewikt', 'enwikt')


def fields(w):
    """Запись слова → {поле выписки: список форм}."""
    out = dict(zip(PERSONS, w['pres']))
    out.update(zip(IMP, w['imp']))
    out.update(past=w['past'], pp=w['pp'], aux=w['aux'])
    return out


def own_dewikt(w, ev):
    parts = w['id'].split(':')
    i = int(parts[2]) - 1 if len(parts) > 2 else 0
    de = ev.get('dewikt', [])
    return de[i] if i < len(de) else None


def sie(x):
    """Imperativ Sie из формы 3 л. мн. ч.: fahren → fahren Sie, stehen auf → stehen Sie auf."""
    ws = x.split()
    return ' '.join([ws[0], 'Sie'] + ws[1:])


def main_first(xs, de, en, seen, votes):
    """Основное значение — первым: во фразах (от двух раз) чаще других — среди тех, у кого два голоса
    (иначе «er ist verhaftet», Zustandspassiv, поднял бы sein); иначе его подтверждает больше источников;
    иначе его ставит первым больше из dewikt и enwikt; иначе — порядок dewikt.
    de — значения записи dewikt, en — списки по записям enwikt, seen — счёт во фразах, votes(x) — голоса."""
    def firsts(x):
        return (de[:1] == [x]) + any(e[:1] == [x] for e in en)
    def phrases(x):
        return seen.get(x, 0) if seen.get(x, 0) >= 2 and votes(x) >= 2 else 0
    return sorted(xs, key=lambda x: (-phrases(x), -votes(x), -firsts(x), de.index(x) if x in de else len(de)))


def order(w, ev, field, xs, seen):
    de = own_dewikt(w, ev) or {}
    src = AUX_SOURCES if field == 'aux' else FORM_SOURCES
    return main_first(xs, de.get(field, []), [e.get(field, []) for e in ev.get('enwikt', [])], seen.get(field, {}),
                      lambda x: words.votes(ev, field, x, src))


def phrase_forms():
    """id записи → поле → {значение: сколько раз} во фразах Tatoeba: форма Präsens по лицу, Imperativ,
    Partizip II и вспомогательный Perfekt (haben/sein во фразе с Partizip II этой записи)."""
    slot = {('1', 'Sing'): '1s', ('2', 'Sing'): '2s', ('3', 'Sing'): '3s',
            ('1', 'Plur'): '1p', ('2', 'Plur'): '2p', ('3', 'Plur'): '3p'}
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            tok = json.loads(line)['tok']
            aux = {t[1] for t in tok if t[2] == 'AUX' and t[1] in ('haben', 'sein') and 'VerbForm=Fin' in t[3]}
            for i, (text, lemma, upos, morph, ref) in enumerate(tok):
                if not ref or not ref.startswith('v:'):
                    continue
                m = dict(kv.split('=', 1) for kv in morph.split('|') if '=' in kv)
                w = text if i else text[0].lower() + text[1:]
                if m.get('VerbForm') == 'Part' and len(aux) == 1:
                    out[ref]['pp'][w] += 1
                    out[ref]['aux'][next(iter(aux))] += 1
                elif m.get('Mood') == 'Ind' and m.get('Tense') == 'Pres' and (s := slot.get((m.get('Person'), m.get('Number')))):
                    out[ref][s][w] += 1
    return out


def check_verb(w, ev, err, warn, seen=None):
    if not words.check_head(w, VERB_KEYS, VERB_OPT, 'v', err):
        return
    if not (isinstance(w['pres'], list) and len(w['pres']) == 6 and isinstance(w['imp'], list) and len(w['imp']) == 3):
        err('schema', w, 'pres — шесть списков, imp — три')
        return
    if not set(w['aux']) <= {'haben', 'sein'} or not isinstance(w['sep'], bool):
        err('schema', w, f'aux {w["aux"]}, sep {w["sep"]}')
    if ev is None:
        err('evidence', w, 'нет выписки из источников')
        return
    f = fields(w)
    for k, xs in f.items():
        if k in w['decided']:
            continue
        if k == 'Sie':
            # Sie — не голосами, а построением из подтверждённой 3 л. мн. ч. и строкой dewikt
            de = (own_dewikt(w, ev) or {}).get('Sie', [])
            bad = [x for x in xs if x not in {sie(y) for y in f['3p']} or x not in de]
            if bad or bool(xs) != bool(de):
                err('Sie-proof', w, f'{xs}: не «3 л. мн. ч. + Sie» или нет у dewikt ({de})')
            continue
        src = AUX_SOURCES if k == 'aux' else FORM_SOURCES
        if not xs:
            if words.speaks(ev, k, src) >= 2:
                err(f'{k}-empty', w, 'пусто, а источники форму дают')
            continue
        for i, x in enumerate(xs):
            words.proof(ev, k, x, w, err, warn, i == 0, src)
        if seen is not None and len(xs) > 1:
            want = order(w, ev, k, xs, seen.get(w['id'], {}))
            if want != xs:
                err(f'{k}-order', w, f'основное значение первым: {want} (docs/data-model.md, «Глагол»)')
    if 'sep' not in w['decided'] and w['pres'][2] and w['sep'] != (' ' in w['pres'][2][0]):
        err('sep', w, f'sep {w["sep"]}, а 3 л. ед. ч. {w["pres"][2][0]}')
    words.check_translations(w, ev, err)
    words.check_freq(w, ev, err)
