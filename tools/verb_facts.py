"""Выводы о глаголах курса по фразам Tatoeba — не поля words/, считаются при сборке (build.py) и в проверке (verify.py).

- refl — учим возвратное значение (docs/data-model.md, «Глагол»): возвратное местоимение во фразах, где глагол курса
  один, не реже REFL_SHARE от REFL_MIN фраз, и возвратное — винительное: у ich и du mich, dich чаще, чем mir, dir.
  Дательное возвратное (ich höre mir das an, du nimmst dir frei) — не возвратный глагол: формы те же, а местоимение
  другого ряда (с упражнением на падежи).
- asked — лица, о которых спрашиваем: у безличных (от ASKED_MIN фраз, где глагол курса один, и ни в одной личная форма
  — своя или вспомогательного, «Was hat sich ereignet?» — не у ich, du, wir, ihr: es regnet, es lohnt sich) — только
  3 л., какие во фразах есть; у остальных None — все лица с формой.
"""
import collections

from morph import slots, reflexive, reflexive_case

REFL_SHARE, REFL_MIN = 0.6, 5
ASKED_MIN = 10
PERSONS = ('1s', '2s', '3s', '1p', '2p', '3p')


def verb_facts(sentences, verbs):
    """sentences — фразы Tatoeba; verbs — id → запись глагола курса. Возвращает id → {refl, asked}."""
    said, refl, case = collections.Counter(), collections.Counter(), collections.defaultdict(collections.Counter)
    seen = collections.defaultdict(collections.Counter)
    for s in sentences:
        tok = s['tok']
        one = {t[4] for t in tok if t[2] == 'VERB' and t[4] in verbs}
        if len(one) != 1:
            continue
        v = next(iter(one))
        said[v] += 1
        seen[v].update(set(slots(tok)))
        refl[v] += reflexive(tok)
        c = reflexive_case(tok)
        if c:
            case[v][c] += 1
    out = {}
    for v, w in verbs.items():
        k = said[v]
        r = k >= REFL_MIN and refl[v] / k >= REFL_SHARE and case[v]['acc'] >= case[v]['dat']
        sl = seen[v]
        impersonal = k >= ASKED_MIN and not any(sl[p] for p in ('1s', '2s', '1p', '2p'))
        asked = [p for p in ('3s', '3p') if sl[p] and w['pres'][PERSONS.index(p)]] if impersonal else None
        out[v] = {'refl': r, 'asked': asked or None}
    return out
