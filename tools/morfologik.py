"""Чтение словаря morfologik (CFSA2 + .info) без Java: german-pos-dict LanguageTool → (форма, лемма, тег).

Формат — morfologik-fsa 2.x (CFSA2.java): заголовок «\\fsa», версия 0xC6, флаги (2 байта), таблица меток,
дальше дуги: байт флагов (0x80 — цель сразу за последней дугой узла, 0x40 — последняя дуга, 0x20 — конец
слова, младшие 5 бит — номер метки в таблице или 0 и метка следующим байтом), адрес цели — v-int.
Строка словаря: форма, разделитель, основа (кодировщик SUFFIX: байт 'A'+n — срезать n байт с конца формы,
дальше — что дописать), разделитель, тег.
"""
import re

NEXT, LAST, FINAL, LABEL = 0x80, 0x40, 0x20, 0x1F
NUMBERS = 1 << 8


def _vint(a, i):
    v = s = 0
    while True:
        b = a[i]
        v |= (b & 0x7F) << s
        if b < 0x80:
            return v
        i, s = i + 1, s + 7


class FSA:
    def __init__(self, data):
        if data[:4] != b'\\fsa' or data[4] != 0xC6:
            raise ValueError('не CFSA2')
        flags = int.from_bytes(data[5:7], 'big')
        self.numbers = bool(flags & NUMBERS)
        n = data[7]
        self.labels = data[8:8 + n]
        self.a = data[8 + n:]

    def first(self, node):
        if not self.numbers:
            return node
        while self.a[node] & 0x80:
            node += 1
        return node + 1

    def skip(self, arc):
        f = self.a[arc]
        arc += 1
        if not f & LABEL:
            arc += 1
        if not f & NEXT:
            while self.a[arc] & 0x80:
                arc += 1
            arc += 1
        return arc

    def label(self, arc):
        f = self.a[arc]
        return self.labels[f & LABEL] if f & LABEL else self.a[arc + 1]

    def target(self, arc):
        if self.a[arc] & NEXT:
            while not self.a[arc] & LAST:
                arc = self.skip(arc)
            return self.skip(arc)
        f = self.a[arc]
        return _vint(self.a, arc + 1 + (0 if f & LABEL else 1))

    def sequences(self):
        """Все последовательности байт автомата, обходом в глубину; цель 0 — терминальный узел."""
        a, buf = self.a, bytearray()
        stack = [(self.first(self.target(self.first(0))), 0)]
        while stack:
            arc, depth = stack.pop()
            del buf[depth:]
            f = a[arc]
            if not f & LAST:
                stack.append((self.skip(arc), depth))
            buf.append(self.label(arc))
            if f & FINAL:
                yield bytes(buf)
            t = self.target(arc)
            if t:
                stack.append((self.first(t), depth + 1))


def read(dict_path):
    """(форма, лемма, тег) по .dict и .info рядом (кодировщик SUFFIX)."""
    info = open(dict_path[:-5] + '.info', encoding='utf-8').read()
    m = re.search(r'fsa\.dict\.separator=(.)', info)
    if not m:
        raise ValueError('нет fsa.dict.separator')
    sep = m.group(1).encode()
    if 'fsa.dict.encoder=SUFFIX' not in info:
        raise ValueError('ожидается fsa.dict.encoder=SUFFIX')
    fsa = FSA(open(dict_path, 'rb').read())
    for seq in fsa.sequences():
        word, enc, tag = seq.split(sep, 2)
        cut = (enc[0] - ord('A')) & 0xFF
        base = (word[:len(word) - cut] if cut != 255 else b'') + enc[1:]
        yield word.decode('utf-8'), base.decode('utf-8'), tag.decode('utf-8')
