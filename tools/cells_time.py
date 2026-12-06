"""Рамки «am, um, im» (docs/ex-time.md, cells/time.yaml): пропуск — am, um или im прямо перед словом времени, кнопки —
все три (buttons), ответ — предлог из фразы (right). Клетка — по слову времени:
  time-am — день недели, часть суток или Wochenende, дата (am 22. März)
  time-um — время на часах: число + Uhr, halb или Viertel + число, Mitternacht
  time-im — месяц, время года
Между предлогом и словом можно одно прилагательное (am frühen Morgen, im letzten Sommer). Дни недели, месяцы и времена
года — списки правил rules/gender.yaml (weekdays, seasons-months: слова, у которых в dewikt родовое понятие — эта
группа). Рамка годится, только если предлог фразы — тот, что даёт правило: так отсекаются «um» перед числом без времени
и разметка не нужна. Общий отбор — tools/cells.py.
"""
import os, re

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANSWERS = {'am', 'um', 'im'}
BUTTONS = ['am', 'um', 'im']
# части суток (de.wikipedia «Präposition»: «des Tages oder der Tageszeit: an»; en.wikibooks: «am Wochenende»); Nacht —
# in der Nacht, не am: не спрашиваем
DAYPARTS = {'Morgen', 'Vormittag', 'Mittag', 'Nachmittag', 'Abend', 'Wochenende'}
SEASONS = {'Frühling', 'Sommer', 'Herbst', 'Winter'}
# порядковое числительное даты: 22., dritten, zwanzigsten
ORDINAL = re.compile(r'^(\d{1,2}\.|\w+s?ten)$')
CLOCK = re.compile(r'^\d{1,2}([.:]\d{2})?$')


def lists():
    rules = {r['id']: r for r in yaml.safe_load(open(os.path.join(ROOT, 'rules', 'gender.yaml'), encoding='utf-8'))}
    return set(rules['weekdays']['when']['list']), set(rules['seasons-months']['when']['list'])


WEEKDAYS, MONTHS_SEASONS = lists()
MONTHS = MONTHS_SEASONS - SEASONS


def kind(tok, j):
    """Слово времени с токена j: (клетка, вариант why, последний токен) или None."""
    if j + 1 < len(tok) and ORDINAL.match(tok[j][0]) and tok[j + 1][0] in MONTHS:
        return 'time-am', 2, j + 1
    if j < len(tok) and tok[j][2] == 'ADJ' and j + 1 < len(tok) and tok[j + 1][0] in WEEKDAYS | DAYPARTS | MONTHS_SEASONS:
        j += 1
    if j >= len(tok):
        return None
    w = tok[j][0]
    nxt = tok[j + 1][0] if j + 1 < len(tok) else ''
    if w in WEEKDAYS:
        return 'time-am', 0, j
    if w in DAYPARTS:
        return 'time-am', 1, j
    if CLOCK.match(w) and nxt == 'Uhr' or w in ('halb', 'Viertel') and tok[j + 1:j + 2] and tok[j + 1][2] == 'NUM':
        return 'time-um', 0, j + 1
    if w == 'Mitternacht':
        return 'time-um', 0, j
    if w in MONTHS:
        return 'time-im', 0, j
    if w in SEASONS:
        return 'time-im', 1, j
    return None


RIGHT = {'time-am': ('am', 'an'), 'time-um': ('um',), 'time-im': ('im', 'in')}


def gaps(ss, words):
    """Пропуски: (фраза, клетка, номер токена, решающее [от, до] — слово времени, поля рамки: buttons, right, why)."""
    for s in ss:
        tok = s['tok']
        for i, t in enumerate(tok):
            p = t[0].lower()
            if p not in ANSWERS or not (k := kind(tok, i + 1)):
                continue
            cell, why, last = k
            if p == RIGHT[cell][0]:
                yield s, cell, i, (i + 1, last), {'buttons': BUTTONS, 'right': p, 'why': why}


def intro(f):
    """На знакомстве сначала главное у клетки: день недели, месяц."""
    return f['why']


def distinct(f):
    """На знакомстве — по фразе на каждый вид слова времени: день недели, часть суток, дата; месяц, время года."""
    return f['why']


def share(ss):
    """Доля правила на разметке фраз: у скольких слов времени прямо после предлога (am, an, um, im, in) предлог — тот, что
    даёт правило (верно, всего). an и in — с другим артиклем (an diesem Sonntag, in diesem Sommer)."""
    ok = n = 0
    for s in ss:
        tok = s['tok']
        for i, t in enumerate(tok[:-1]):
            p = t[0].lower()
            if p not in ('am', 'an', 'um', 'im', 'in'):
                continue
            j = i + 2 if p in ('an', 'in') and tok[i + 1][2] == 'DET' else i + 1
            if k := kind(tok, j):
                n += 1
                ok += p in RIGHT[k[0]]
    return ok, n
