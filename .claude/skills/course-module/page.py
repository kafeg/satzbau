"""Вики-текст раздела источника — так его видит tools/check_sources.py: из него берём строку `find` дословно.

  .venv/bin/python -I .claude/skills/course-module/page.py en-wp-orth Consonants   (нужна сеть; '' — вводная часть)
  .venv/bin/python -I .claude/skills/course-module/page.py en-wp-orth              (только заголовки)
"""
import os, sys

import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from check_sources import HEAD, raw, section  # noqa: E402


def main(key, at=None):
    with open(os.path.join(ROOT, 'rules', 'sources.yaml'), encoding='utf-8') as f:
        url = yaml.safe_load(f)[key]['url']
    text = raw(url)
    if at is None:
        for h in HEAD.finditer(text):
            print(h.group(0))
        return
    sec = section(text, at)
    print(sec if sec is not None else f'нет раздела «{at}»: запусти без него, будут заголовки')


if __name__ == '__main__':
    main(*sys.argv[1:3])
