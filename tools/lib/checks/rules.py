"""Правила грамматики (docs/rules.md): у каждого — два источника и проверка на словаре.

Не собирается правило без двух разных источников, без раздела и строки в каждом, с источником
не из списка, без выписки evidence/rules.jsonl или с пометкой LLM. Доля и исключения не пишутся
руками — их считают import_rules.py (весь словарь) и эта проверка (слова базы).
"""
import collections, json, urllib.parse

import hints

ALLOWED = ('wikipedia.org', 'wikibooks.org', 'wiktionary.org', 'wikivoyage.org', 'commons.wikimedia.org')
WHEN = {'suffix', 'list', 'head', 'person', 'imp', 'perf', 'past'}


def check_rules(words, errors, warnings):
    rules, stats, heads, sources = hints.load()
    for k, s in sources.items():
        host = urllib.parse.urlparse(s['url']).netloc
        if not host.endswith(ALLOWED) or not s.get('license'):
            errors['rule-source'].append(f'{k}: {host} не из списка свободных источников или нет лицензии')
    seen = collections.Counter(r['id'] for r in rules)
    for r in rules:
        rid = r.get('id')
        if seen[rid] > 1:
            errors['rule-id'].append(f'{rid}: повторяется')
        if 'llm' in json.dumps(r, ensure_ascii=False).lower():
            errors['rule-llm'].append(f'{rid}: правило или его источник от LLM')
        then = r.get('then', {})
        f, v = next(iter(then.items()), (None, None))
        when = r.get('when', {})
        main, extra = set(when) & WHEN, set(when) - WHEN
        if extra - {'gender', 'stem', 'umlaut', *hints.PERF_WHEN, *hints.SUFFIX_WHEN} or len(main) > 1 or not when or ('gender' in when and ('head' in main or f == 'gender')):
            errors['rule-schema'].append(f'{rid}: условие {when} — одно из {sorted(WHEN)}; gender — само или с suffix/list, не для рода')
        elif set(when) & hints.SUFFIX_WHEN and 'suffix' not in when:
            errors['rule-schema'].append(f'{rid}: plural и not — только вместе с suffix')
        elif 'gender' in when and (not isinstance(when['gender'], list) or not when['gender'] or set(when['gender']) - set(hints.ARTICLE)):
            errors['rule-schema'].append(f'{rid}: gender {when["gender"]} — непустой список из {sorted(hints.ARTICLE)}')
        if len(then) != 1 or f not in hints.FIELDS or v not in hints.FIELDS[f]:
            errors['rule-schema'].append(f'{rid}: then {then} — одно поле из {sorted(hints.FIELDS)} с допустимым значением')
        elif (v == 'head') != ('head' in r.get('when', {})):
            errors['rule-schema'].append(f'{rid}: «как у последней части» — только с условием head')
        if ('person' in when) != (f == 'pres') or 'person' in when and when['person'] not in hints.PERSONS:
            errors['rule-schema'].append(f'{rid}: окончание Präsens (pres) — только с условием person из {hints.PERSONS}')
        if ('imp' in when) != (f == 'imp') or 'imp' in when and (when['imp'] not in hints.IMP or not r.get('title')):
            errors['rule-schema'].append(f'{rid}: Imperativ (imp) — только с условием imp из {hints.IMP} и с title')
        if ('perf' in when) != (f == 'perf') or 'perf' in when and (when['perf'] not in hints.PERF or not r.get('title')):
            errors['rule-schema'].append(f'{rid}: Perfekt (perf) — только с условием perf из {hints.PERF} и с title')
        if ('past' in when) != (f == 'past') or 'past' in when and (f'past:{when["past"]}' not in hints.TRUTH or not r.get('title')):
            errors['rule-schema'].append(f'{rid}: Präteritum (past) — только с условием past (лицо, кроме 3s) и с title')
        for k, vs in hints.PERF_WHEN.items():
            if k in when and ('perf' not in when or when[k] not in vs):
                errors['rule-schema'].append(f'{rid}: {k} — одно из {vs}, только с perf')
        if 'umlaut' in when and (when.get('imp') != 'du' or when['umlaut'] is not True):
            errors['rule-schema'].append(f'{rid}: umlaut: true — только с imp: du')
        if 'stem' in when and ('person' not in when or not isinstance(when['stem'], list) or not when['stem']):
            errors['rule-schema'].append(f'{rid}: stem — непустой список букв, только с person')
        if 'list' in r.get('when', {}) and not r.get('title'):
            errors['rule-schema'].append(f'{rid}: у списка нужен title')
        srcs_ = r.get('sources', [])
        if len({s.get('src') for s in srcs_}) < 2:
            errors['rule-sources'].append(f'{rid}: источников {len({s.get("src") for s in srcs_})}, нужно минимум два разных')
        for s in srcs_:
            if s.get('src') not in sources or not s.get('at') or not s.get('find'):
                errors['rule-sources'].append(f'{rid}: источник {s} — нужны src из sources.yaml, at и find')
        if rid not in stats or not stats[rid]['n']:
            errors['rule-stats'].append(f'{rid}: нет выписки в evidence/rules.jsonl (tools/import_rules.py)')
    if any(errors.get(k) for k in ('rule-schema', 'rule-stats')):
        return 0
    # слова базы: подсказка согласована со значением слова; исключения — предупреждением, со списком
    n = 0
    for w in words:
        if not w.get('level') or w.get('number') == 'pl':
            continue
        for name in hints.NAMES:
            h = hints.hint(w, name, rules, stats, heads)
            if not h:
                continue
            n += 1
            if not h['ok']:
                warnings['rule-exception'].append(f'{w["id"]}: {w["lemma"]} — исключение из {h["rule"]}')
    return n
