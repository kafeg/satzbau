"""Прилагательные: что объявляет часть речи общей проверке (checks/words.py, check_word).

Форм в записи пока нет: «Словам» нужны лемма и перевод. Степени сравнения (cmp, sup) встанут полями с
упражнением на сравнение — голосами, как формы других частей речи.
"""
KEY = 'a'
KEYS = ['id', 'lemma', 'ru', 'en', 'freq', 'level', 'decided', 'skip']
OPT = {'sense'}
VOICES: dict[str, tuple[str, ...]] = {}
MARKED = ()


def seen(ws):
    return {}


def shape(w, err):
    return True


def values(w):
    return {}


def empty(w, ev, field, err, warn):
    pass


def order(w, ev, field, xs, seen):
    return None


def own(w, ev, err, warn):
    pass
