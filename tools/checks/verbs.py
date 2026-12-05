"""Глаголы: что объявляет часть речи общей проверке (checks/words.py, check_word).

Поля форм в выписке плоские: 1s…3p (Präsens по лицам), past (3 л. ед. ч.), pp, aux, du, ihr, Sie (Imperativ).
В записи слова: pres — шесть списков (ich, du, er, wir, ihr, sie), imp — три (du, ihr, Sie); первое
значение каждого списка — основное (docs/data-model.md, «Глагол»).
"""
import collections, glob, json, os, re

from srcs import IMP, PERSONS, ROOT, norm, ru_items
import clozes
from checks import words
from morph import Morph, cell, one, particle, verb_key

KEY = 'v'
KEYS = ['id', 'lemma', 'pres', 'past', 'pp', 'aux', 'sep', 'imp', 'ru', 'en', 'freq', 'level', 'decided', 'skip']
OPT = {'sense'}
# голоса о формах: три Викисловаря и LanguageTool (Morphy, вне Викисловаря); aux — два Викисловаря
FORM_SOURCES = words.WIKT + ('ltdict',)
AUX_SOURCES = ('dewikt', 'enwikt')
# поле → источники (docs/data-model.md, «Подтверждение»); Imperativ Sie и sep — в own
VOICES = {**{f: FORM_SOURCES for f in PERSONS + ('past', 'pp') + IMP[:2]}, 'aux': AUX_SOURCES}
# клетки с пометами (words.marked): форма с пометой без decided в запись не идёт (frägst, frug, beutst, Imperativ beut)
MARKED = PERSONS + ('past', 'du', 'ihr')


def fields(w: words.Word) -> dict[str, list[str]]:
    """Запись слова → {поле выписки: список форм}."""
    out: dict[str, list[str]] = dict(zip(PERSONS, w['pres']))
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
                            lambda x: words.votes(ev, field, x, src), corpus=ev.get('corpus') if field in MARKED else None,
                            other={x for k, v in fields(w).items() if k != field for x in v} if 'pres' in w else ())


def phrase_forms(ws):
    """id записи → клетка → {форма: сколько раз} во фразах Tatoeba: Präsens по лицу, Präteritum (past) и Imperativ
    du, ihr — форма с приставкой в конце, как в записи (fährt ab); Partizip II и вспомогательный — только во фразах с
    Perfekt этой записи (clozes.perfekt: «ist gebaut worden» — пассив, не Perfekt werden). ws — записи глаголов по id: у отделяемого приставку берём из записи."""
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for p in glob.glob(os.path.join(ROOT, 'sentences', 'tatoeba', '*.jsonl')):
        for line in open(p, encoding='utf-8'):
            tok = json.loads(line)['tok']
            for i, (text, _lemma, _upos, morph, ref) in enumerate(tok):
                w = ws.get(ref) if ref else None
                if not w:
                    continue
                f = cell(morph)
                if f == 'pp':
                    hit = clozes.perfekt(w, tok)
                    if hit and hit[1] == i:
                        out[ref]['pp'][text] += 1
                        out[ref]['aux'][tok[hit[0]][1]] += 1
                elif f in PERSONS or f in ('du', 'ihr') or f is None and _past(morph):
                    out[ref][f or 'past'][verb_key(text, i, particle(w, text))] += 1
    return out


def _past(morph):
    """Präteritum 1 и 3 л. ед. ч. — форма поля past (sandte, stand auf)."""
    m = Morph(morph)
    return one(m, 'Mood') == 'Ind' and one(m, 'Tense') == 'Past' and one(m, 'Number') == 'Sing' and one(m, 'Person') in ('1', '3')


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
    sense_pair(w, ev, err)


# ——— омонимы: формы и значение — из одной записи (docs/data-model.md, «Глагол: омонимы») ———

def main_forms(e):
    """Основные формы записи, по которым различаются омонимы: Präteritum и вспомогательный глагол."""
    return (e.get('past') or [''])[0], (e.get('aux') or [''])[0]


def homonym(ev):
    """У леммы записи dewikt с разными основными формами: у каждой своё значение — schuf «создавать» и schaffte
    «справиться»; zog hin с sein «направляться» и с haben «тянуть». Таблица спряжения у dewikt на все записи
    одна, а Präteritum и aux у записи — свои."""
    return len({main_forms(e) for e in ev.get('dewikt', []) if e.get('past')}) > 1


def same_forms(forms, es):
    """Записи источника с этими основными формами (past, aux): у омонима значения — только в записи со своими
    формами; запись без Präteritum (ruwikt без таблицы) о значении омонима ничего не говорит, без aux — aux не
    различает (enwikt: одна этимология с haben и sein)."""
    past, aux = forms
    return [e for e in es if past and past in e.get('past', []) and (not aux or not e.get('aux') or aux in e['aux'])]


def _items(xs):
    """Переводы → нормированные слова: «справляться / справиться» — два, «to manage» — manage."""
    return {re.sub(r'^to ', '', norm(y)) for x in xs for i in ru_items(x) for y in i.split(' / ')}


def sense_pair(w, ev, err):
    """У записи курса с омонимом ru и en — из записей источников с теми же основными формами (past[0], aux[0]):
    у dewikt и ruwikt — переводы, у enwikt — глоссы. FreeDict формы не знает и не голосует."""
    if not w['level'] or not w['past'] or not homonym(ev):
        return
    forms = main_forms(w)
    de = same_forms(forms, ev.get('dewikt', []))
    known = {'ru': _items([x for e in de for v in e['ru'].values() for x in v] +
                          [x for e in same_forms(forms, ev.get('ruwikt', [])) for x in e['ru']]),
             'en': _items([x for e in de for v in e['en'].values() for x in v] +
                          [g for e in same_forms(forms, ev.get('enwikt', [])) for g in e['en']])}
    for lang in ('ru', 'en'):
        if lang in w['decided'] or not w[lang]:
            continue
        if bad := [x for x in ru_items(w[lang]) if _items([x]) - known[lang]]:
            err(f'{lang}-sense', w, f'{bad}: нет в записях с формами {" + ".join(forms)} — значение другого омонима')


# ——— класс глагола: вывод из форм, нового поля нет (docs/data-model.md, «Глагол: классы») ———
VOWEL = (('au', 'äu'), ('a', 'ä'), ('o', 'ö'), ('e', 'ie'), ('e', 'i'))


def stem(inf):
    """Основа инфинитива: fahren → fahr, wandern → wander, tun → tu."""
    return inf[:-2] if inf.endswith('en') else inf[:-1] if inf.endswith('n') else inf


def _vowel_stems(s):
    """Основа со сменой последней гласной: fahr → fähr, geb → gib/gieb, lauf → läuf, stoß → stöß."""
    out = []
    for a, b in VOWEL:
        i = s.rfind(a)
        # au раньше a: у «lauf» a — часть au, её меняет только пара au → äu
        if i >= 0 and not (a == 'a' and s[i:i + 2] == 'au') and not (a == 'e' and s[i - 1:i + 1] in ('ie', 'ee')):
            out.append(s[:i] + b + s[i + len(a):])
    return out


def _vowels(x):
    return ''.join(c for c in x if c in 'aeiouäöü')


def _fits(form, s, ending):
    """Форма = основа + окончание по правилу (fährt, arbeitest, heißt, hält)."""
    if ending == 'e':
        # ich lehn, ich wandre — разговорная форма без -e и выпавшее e основы — тоже правило
        return form in (s + 'e', s, s[:-2] + s[-1] + 'e')
    if ending == 'st':
        # du heißt, tanzt, becirct (c — как z)
        return form in (s + 'st', s + 'est') or s.endswith(('s', 'ß', 'z', 'x', 'c')) and form == s + 't'
    return form in (s + 't', s + 'et') or s.endswith('t') and form == s


CLASSES = ('weak', 'strong', 'mixed', 'irregular')


def verb_class(lemma, pres, past, pp):
    """Класс глагола по основным формам (первые в списках) — чистая функция, без источников. Термины —
    docs/data-model.md, «Глагол: классы». Возвращает {класс} или {класс, 'vowel'}:
      'weak'      — слабый (schwach): Präteritum «основа + te», Partizip II на -t (machen — machte — gemacht);
      'strong'    — сильный (stark): Präteritum без -te, обычно со сменой гласной (fahren — fuhr — gefahren);
      'mixed'     — смешанный (gemischt): гласная меняется, окончания слабые (bringen — brachte — gebracht);
      'irregular' — неправильный (unregelmäßig): Präteritopräsens — ich и er одной формой (kann, weiß);
                    инфинитив на гласную + n (sein, tun); Präteritum без смены гласной, но с другой основой (hatte)
                    или «согласная + e» без -te (wurde; schrie — сильный);
      'vowel'     — смена гласной в Präsens у du и er (fährst, gibt, läuft, stößt, nimmst).
    Отделяемая приставка не влияет: берётся слово без неё. pres — шесть основных форм (или списки)."""
    first = [(x[0] if isinstance(x, list) else x) if x else '' for x in pres]
    # приставка — всё после глагола: «macht wieder gut» → wiedergut
    prt = ''.join(first[2].split()[1:])
    base = lemma[len(prt):] if prt and lemma.startswith(prt) else lemma
    word = [x.split()[0] if x else '' for x in first]
    s = stem(base)
    # у möchten Präteritum и Partizip II нет
    p = (((past[0] if past else '') if isinstance(past, list) else past or '').split() or [''])[0]
    pt = (pp[0] if pp else '') if isinstance(pp, list) else pp or ''
    if word[0] and word[0] == word[2] \
            or len(base) > 1 and base[-1] == 'n' and base[-2] in 'aiouäöü' \
            or p.endswith('te') and p not in (s + 'te', s + 'ete') and _vowels(p[:-2]) == _vowels(s) \
            or len(p) > 1 and p[-1] == 'e' and p[-2] not in 'aeiouäöüt':
        out = {'irregular'}
    elif p in (s + 'te', s + 'ete') and pt.endswith('t'):
        out = {'weak'}
    elif p.endswith('te') and pt.endswith('t'):
        out = {'mixed'}
    else:
        out = {'strong'}
    du, er = word[1], word[2]
    # смена гласной — по гласным основы, согласные не важны: nehm → nimm (nimmst), tret → tritt
    if du and er and not _fits(er, s, 't') and _vowels(du) in {_vowels(v) for v in _vowel_stems(s)}:
        out.add('vowel')
    return out
