#!/usr/bin/env python3
"""Сторож слоёв конвейера (docs/data-model.md, «Конвейер: файлы и слои»). Упало — чини причину по сообщению;
правило меняется только вместе с этим разделом.

  python3 -I tools/tests/test_arch.py
"""
import ast, glob, os, re, unittest

TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(TOOLS)
POS_NAMES = {'noun', 'nouns', 'verb', 'verbs', 'adj', 'adjs', 'conj', 'conjs', 'question', 'questions', 'formula', 'formulas'}
# храповик: имена частей речи строкой по файлу — только вниз. Снизилось — снизь число здесь тем же коммитом.
# lib/cells.py: 'adj' — имя правила клеток; lib/lexicon.py и lib/srcs.py — в основном части речи Викисловаря.
POS_RATCHET = {
    'build.py': 4, 'import_examples.py': 3, 'import_rules.py': 4, 'import_themes.py': 3, 'verify.py': 2,
    'lib/cells.py': 1, 'lib/checks/words.py': 1, 'lib/clozes.py': 6, 'lib/examples.py': 9, 'lib/lexicon.py': 8,
    'lib/past.py': 4, 'lib/srcs.py': 1, 'lib/translations.py': 2,
}


def rel(p):
    return os.path.relpath(p, TOOLS)


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


FILES = sorted(rel(p) for p in glob.glob(os.path.join(TOOLS, '**', '*.py'), recursive=True))
COMMANDS = {f[:-3] for f in FILES if '/' not in f}
LIB = {re.sub(r'(/__init__)?\.py$', '', f[4:]).replace('/', '.'): f for f in FILES if f.startswith('lib/')}
TREES = {f: ast.parse(read(os.path.join(TOOLS, f))) for f in FILES}


def imports(f):
    out = set()
    for n in ast.walk(TREES[f]):
        if isinstance(n, ast.Import):
            out |= {a.name for a in n.names}
        elif isinstance(n, ast.ImportFrom) and n.module and not n.level:
            out |= {n.module} | {f'{n.module}.{a.name}' for a in n.names}
    return out


def docstrings(tree):
    return {id(n.body[0].value) for n in ast.walk(tree) if isinstance(n, (ast.Module, ast.FunctionDef, ast.ClassDef))
            and n.body and isinstance(n.body[0], ast.Expr) and isinstance(n.body[0].value, ast.Constant)}


def strings(f):
    skip = docstrings(TREES[f])
    return [(n.lineno, n.value) for n in ast.walk(TREES[f]) if isinstance(n, ast.Constant) and isinstance(n.value, str)
            and id(n) not in skip]


class Arch(unittest.TestCase):
    def test_no_cycles_in_lib(self):
        graph = {m: sorted(d for d in imports(f) if d in LIB and d != m) for m, f in LIB.items()}
        state, cycles = {}, []

        def walk(m, path):
            if state.get(m) == 2:
                return
            if state.get(m) == 1:
                cycles.append(' → '.join(path[path.index(m):] + [m]))
                return
            state[m] = 1
            for d in graph[m]:
                walk(d, path + [m])
            state[m] = 2
        for m in graph:
            walk(m, [])
        self.assertEqual(cycles, [], 'цикл импорта: общий код — в модуль ниже, который импортируют оба')

    def test_commands_are_not_imported(self):
        bad = [f'{f}: {d}' for f in FILES for d in sorted(imports(f) & COMMANDS)]
        bad += [f'{f}: importlib' for f in LIB.values() if 'importlib' in imports(f)]
        self.assertEqual(bad, [], 'команду не импортируют: нужное двум — в tools/lib/')

    def test_words_read_in_one_place(self):
        bad = []
        for f in FILES:
            if f in ('lib/wordfiles.py', 'tests/test_arch.py'):
                continue
            for n in ast.walk(TREES[f]):
                if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == 'join' and \
                        any(isinstance(a, ast.Constant) and a.value == 'words' for a in n.args):
                    bad.append(f'{f}:{n.lineno}')
            bad += [f'{f}:{line}' for line, v in strings(f) if v.startswith('words/')]
        self.assertEqual(bad, [], 'words/ читает и пишет только lib/wordfiles.py (load, course, dump)')

    def test_one_definition(self):
        for name, where in (('feats', 'lib/morph.py'), ('MIN_SHARE', 'lib/srcs.py')):
            found = [f for f in FILES for n in ast.walk(TREES[f])
                     if isinstance(n, ast.FunctionDef) and n.name == name
                     or isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in n.targets)]
            self.assertEqual(found, [where], f'{name} определяется один раз — в {where}, остальные импортируют')

    def test_pos_names_ratchet(self):
        own = {f'lib/checks/{n}.py' for n in POS_NAMES}
        have = {}
        for f in FILES:
            if f.startswith(('lib/parts/', 'tests/')) or f in own:
                continue
            k = sum(v in POS_NAMES for _, v in strings(f))
            if k or f in POS_RATCHET:
                have[f] = k
        grew = {f: k for f, k in have.items() if k > POS_RATCHET.get(f, 0)}
        fell = {f: k for f, k in have.items() if k < POS_RATCHET.get(f, 0)}
        self.assertEqual(grew, {}, 'имя части речи строкой в общем коде: спроси объявление (lib/parts), а не имя')
        self.assertEqual(fell, {}, 'стало меньше — снизь POS_RATCHET в этом тесте тем же коммитом')

    def test_file_map(self):
        doc = read(os.path.join(ROOT, 'docs', 'data-model.md'))
        start = doc.index('```\ntools/\n', doc.index('### Конвейер: файлы и слои'))
        block = doc[start + 4:doc.index('```', start + 4)].splitlines()
        stack, listed = [], []
        for line in block:
            indent = len(line) - len(line.lstrip())
            tokens = line.split()
            while stack and stack[-1][0] >= indent:
                stack.pop()
            base = stack[-1][1] if stack else ''
            if tokens and tokens[0].endswith('/'):
                stack.append((indent, base + tokens[0]))
                continue
            for t in tokens:
                if not t.endswith('.py'):
                    break
                listed.append(base + t)
        have = ['tools/' + f for f in FILES]
        self.assertEqual([f for f in have if f not in listed], [], 'нет в карте — допиши строку в docs/data-model.md')
        self.assertEqual([f for f in listed if f not in have], [], 'в карте есть, файла нет — убери строку')


if __name__ == '__main__':
    unittest.main()
