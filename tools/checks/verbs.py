"""Глаголы: что объявляет часть речи общей проверке (checks/words.py, check_word).

Поля форм в выписке плоские: 1s…3p (Präsens по лицам), past (3 л. ед. ч.), pp, aux, du, ihr, Sie (Imperativ).
В записи слова: pres — шесть списков (ich, du, er, wir, ihr, sie), imp — три (du, ihr, Sie); первое
значение каждого списка — основное (docs/data-model.md, «Глагол»).
"""
import collections, glob, json, os

from srcs import IMP, PERSONS, ROOT
from checks import words
from morph import cell, particle, verb_key

KEY = 'v'
KEYS = ['id', 'lemma', 'pres', 'past', 'pp', 'aux', 'sep', 'imp', 'ru', 'en', 'freq', 'level', 'decided', 'skip']
OPT = {'sense'}
# голоса о формах: три Викисловаря и LanguageTool (Morphy, вне Викисловаря); aux — два Викисловаря
FORM_SOURCES = words.WIKT + ('ltdict',)
AUX_SOURCES = ('dewikt', 'enwikt')
# поле → источники (docs/data-model.md, «Подтверждение»); Imperativ Sie и sep — в own
VOICES = {**{f: FORM_SOURCES for f in PERSONS + ('past', 'pp') + IMP[:2]}, 'aux': AUX_SOURCES}


def fields(w):
    """Запись слова → {поле выписки: список форм}."""
    out = dict(zip(PERSONS, w['pres']))
    out.update(zip(IMP, w['imp']))
    out.update(past=w['past'], pp=w['pp'], aux=w['aux'])
    return out


own_dewikt = words.own_dewikt


def sie(x):
    """Imperativ Sie из формы 3 л. мн. ч.: fahren → fahren Sie, stehen auf → stehen Sie auf."""
    ws = x.split()
    return ' '.join([ws[0], 'Sie'] + ws[1:])


def imp_sie(p3, de, has_imp):
    """Imperativ Sie: построение «3 л. мн. ч. + Sie» из подтверждённых форм. Строка dewikt есть — берём её
    формы, совпавшие с построением; нет (таблица возвратного съехала) — построение, если у глагола есть
    Imperativ du или ihr; у модальных его нет."""
    built = [sie(y) for y in p3]
    return [x for x in de if x in built] if de else built if has_imp else []


def seen(ws):
    return phrase_forms({w['id']: w for w in ws})


def order(w, ev, field, xs, seen):
    """Порядок по main_first; seen — счёт во фразах по id записи (phrase_forms)."""
    de = own_dewikt(w, ev) or {}
    src = AUX_SOURCES if field == 'aux' else FORM_SOURCES
    return words.main_first(xs, de.get(field, []), [[e.get(field, []) for e in ev.get('enwikt', [])]],
                            seen.get(w['id'], {}).get(field, {}),
                      lambda x: words.votes(ev, field, x, src))


def phrase_forms(ws):
    """id записи → клетка → {форма: сколько раз} во фразах Tatoeba: Präsens по лицу и Imperativ du, ihr — форма
    с приставкой в конце, как в записи (fährt ab); Partizip II и вспомогательный Perfekt (haben/sein во фразе
    с Partizip II этой записи). ws — записи глаголов по id: у отделяемого приставку берём из записи."""
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            tok = json.loads(line)['tok']
            aux = {t[1] for t in tok if t[2] == 'AUX' and t[1] in ('haben', 'sein') and 'VerbForm=Fin' in t[3]}
            for i, (text, lemma, upos, morph, ref) in enumerate(tok):
                w = ws.get(ref) if ref else None
                if not w:
                    continue
                f = cell(morph)
                if f == 'pp' and len(aux) == 1:
                    out[ref]['pp'][verb_key(text, i, None)] += 1
                    out[ref]['aux'][next(iter(aux))] += 1
                elif f in PERSONS or f in ('du', 'ihr'):
                    out[ref][f][verb_key(text, i, particle(w, text))] += 1
    return out


def shape(w, err):
    if not (isinstance(w['pres'], list) and len(w['pres']) == 6 and isinstance(w['imp'], list) and len(w['imp']) == 3):
        err('schema', w, 'pres — шесть списков, imp — три')
        return False
    if not set(w['aux']) <= {'haben', 'sein'} or not isinstance(w['sep'], bool):
        err('schema', w, f'aux {w["aux"]}, sep {w["sep"]}')
    return True


values = fields


def empty(w, ev, field, err, warn):
    # пусто: безличные (hageln — только er), модальные без Imperativ; ошибка — если два источника форму дают
    if words.speaks(ev, field, VOICES[field]) >= 2:
        err(f'{field}-empty', w, 'пусто, а источники форму дают')


def own(w, ev, err, warn):
    """Imperativ Sie — не голосами, а построением из подтверждённой 3 л. мн. ч. (imp_sie): со строкой dewikt —
    их общие формы, без неё — построение; sep — по формам."""
    if 'Sie' not in w['decided']:
        de = (own_dewikt(w, ev) or {}).get('Sie', [])
        want = imp_sie(w['pres'][5], de, w['imp'][0] or w['imp'][1])
        if w['imp'][2] != want:
            err('Sie-proof', w, f'{w["imp"][2]}: ожидается {want} — {"строка dewikt и" if de else "без строки dewikt:"} '
                'построение «3 л. мн. ч. + Sie»')
    if 'sep' not in w['decided'] and w['pres'][2] and w['sep'] != (' ' in w['pres'][2][0]):
        err('sep', w, f'sep {w["sep"]}, а 3 л. ед. ч. {w["pres"][2][0]}')
