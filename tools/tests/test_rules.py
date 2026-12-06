#!/usr/bin/env python3
"""Тесты правил: проверка не пропускает выдуманное, подсказка выбирается по данным.

  python3 -I tools/tests/test_rules.py
"""
import collections, copy, os, sys, unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
import hints  # noqa: E402
from checks import rules as check  # noqa: E402
import wordfiles  # noqa: E402

REAL = hints.load()


def run(mutate):
    rules, stats, heads, sources = copy.deepcopy(REAL)
    mutate(rules, stats, sources)
    errors, warnings = collections.defaultdict(list), collections.defaultdict(list)
    with mock.patch.object(hints, 'load', return_value=(rules, stats, heads, sources)):
        check.check_rules([], errors, warnings)
    return {k: v for k, v in errors.items() if v}


def found(h):
    """Подсказка есть: без неё тест падает здесь, а не на h['rule']."""
    assert h is not None, 'подсказки нет'
    return h


def rule(rules, rid):
    return next(r for r in rules if r['id'] == rid)


class Guard(unittest.TestCase):
    def test_real_rules_pass(self):
        self.assertEqual(run(lambda *_: None), {})

    def test_one_source_is_not_enough(self):
        def m(rules, stats, sources):
            rule(rules, 'suffix-ung')['sources'] = rule(rules, 'suffix-ung')['sources'][:1]
        self.assertIn('rule-sources', run(m))

    def test_same_source_twice_is_one_source(self):
        def m(rules, stats, sources):
            r = rule(rules, 'suffix-tum')
            r['sources'] = [r['sources'][0], dict(r['sources'][0], find='-um')]
        self.assertIn('rule-sources', run(m))

    def test_source_without_section_or_quote(self):
        def m(rules, stats, sources):
            del rule(rules, 'suffix-ling')['sources'][0]['find']
        self.assertIn('rule-sources', run(m))

    def test_unknown_site_is_rejected(self):
        def m(rules, stats, sources):
            sources['en-wp-gender']['url'] = 'https://example.com/german-genders'
        self.assertIn('rule-source', run(m))

    def test_llm_origin_is_rejected(self):
        def m(rules, stats, sources):
            rule(rules, 'ending-e')['sources'][0]['at'] = 'llm:claude-opus-5-5:2026-11-26'
        self.assertIn('rule-llm', run(m))

    def test_rule_without_dictionary_check(self):
        def m(rules, stats, sources):
            rules.append({'id': 'suffix-xyz', 'when': {'suffix': 'xyz'}, 'then': {'gender': 'n'},
                          'sources': copy.deepcopy(rule(rules, 'suffix-ung')['sources'])})
        self.assertIn('rule-stats', run(m))

    def test_claim_about_unknown_field(self):
        def m(rules, stats, sources):
            rule(rules, 'suffix-ung')['then'] = {'plural': 'en'}
        self.assertIn('rule-schema', run(m))

    def test_head_value_without_head_condition(self):
        def m(rules, stats, sources):
            rule(rules, 'suffix-ung')['then'] = {'gender': 'head'}
        self.assertIn('rule-schema', run(m))

    def test_two_conditions_in_one_rule(self):
        def m(rules, stats, sources):
            rule(rules, 'suffix-in')['when']['list'] = ['Bein']
        self.assertIn('rule-schema', run(m))

    def test_suffix_refinement_needs_a_suffix(self):
        def m(rules, stats, sources):
            rule(rules, 'weekdays')['when']['not'] = ['ee']
        self.assertIn('rule-schema', run(m))

    def test_gender_condition_on_a_gender_rule(self):
        def m(rules, stats, sources):
            rule(rules, 'suffix-ung')['when']['gender'] = ['f']
        self.assertIn('rule-schema', run(m))

    def test_gender_condition_must_be_a_gender(self):
        def m(rules, stats, sources):
            rule(rules, 'pl-in')['when']['gender'] = ['x']
        self.assertIn('rule-schema', run(m))

    def test_present_ending_needs_a_person(self):
        def m(rules, stats, sources):
            del rule(rules, 'pres-2s')['when']['person']
        self.assertIn('rule-schema', run(m))

    def test_person_condition_only_for_present(self):
        def m(rules, stats, sources):
            rule(rules, 'suffix-ung')['when'] = {'person': '2s'}
        self.assertIn('rule-schema', run(m))

    def test_unknown_person(self):
        def m(rules, stats, sources):
            rule(rules, 'pres-2s')['when']['person'] = '4s'
        self.assertIn('rule-schema', run(m))

    def test_imperative_needs_imp_condition_and_title(self):
        def m(rules, stats, sources):
            rule(rules, 'imp-du')['when'] = {'person': '2s'}
        self.assertIn('rule-schema', run(m))
        def m2(rules, stats, sources):
            del rule(rules, 'imp-ihr')['title']
        self.assertIn('rule-schema', run(m2))

    def test_umlaut_only_with_du(self):
        def m(rules, stats, sources):
            rule(rules, 'imp-ihr')['when']['umlaut'] = True
        self.assertIn('rule-schema', run(m))

    def test_unknown_plural_type(self):
        def m(rules, stats, sources):
            rule(rules, 'pl-ung')['then'] = {'plural': '-en'}
        self.assertIn('rule-schema', run(m))


class Choice(unittest.TestCase):
    def hint(self, lemma, gender, compound=None, plural=()):
        rules, stats, heads, _ = REAL
        return hints.hint({'lemma': lemma, 'gender': [gender], 'compound': compound, 'plural': list(plural)}, 'gender', rules, stats, heads)

    def test_suffix(self):
        self.assertEqual(self.hint('Zeitung', 'f'), {'rule': 'suffix-ung', 'ok': True, 'head': None})

    def test_suffix_is_the_suffix(self):
        # -in — женская форма слова-лица (мн. ч. -innen); Bein, Termin — не исключения из -in. -e — не -ee: Kaffee
        self.assertEqual(self.hint('Lehrerin', 'f', plural=['Lehrerinnen']), {'rule': 'suffix-in', 'ok': True, 'head': None})
        self.assertNotEqual((self.hint('Termin', 'm', plural=['Termine']) or {}).get('rule'), 'suffix-in')
        self.assertNotEqual((self.hint('Kaffee', 'm', plural=['Kaffees']) or {}).get('rule'), 'ending-e')

    def test_compound_beats_ending(self):
        # Kinderzimmer кончается на -er (обычно der), но это das Zimmer
        self.assertEqual(self.hint('Kinderzimmer', 'n'), {'rule': 'compound', 'ok': True, 'head': 'Zimmer'})

    def test_compound_field_of_the_word(self):
        self.assertEqual(found(self.hint('Liniennummer', 'f', 'Nummer'))['head'], 'Nummer')

    def test_exception_is_named(self):
        self.assertEqual(self.hint('Auge', 'n'), {'rule': 'ending-e', 'ok': False, 'head': None})
        self.assertEqual(self.hint('Kuchen', 'm'), {'rule': 'suffix-chen', 'ok': False, 'head': None})

    def test_group(self):
        self.assertEqual(self.hint('Montag', 'm'), {'rule': 'weekdays', 'ok': True, 'head': None})
        self.assertEqual(self.hint('Norden', 'm'), {'rule': 'compass', 'ok': True, 'head': None})
        self.assertEqual(self.hint('Wein', 'm'), {'rule': 'alcohol', 'ok': True, 'head': None})
        # das Bier — исключение; называется самое надёжное из подходящих правил: -er → der, не напитки
        self.assertEqual(self.hint('Bier', 'n'), {'rule': 'ending-er', 'ok': False, 'head': None})
        rules, stats, _, _ = REAL
        self.assertEqual(stats['alcohol'], {'id': 'alcohol', 'n': 4, 'ok': 3})

    def test_no_rule_no_hint(self):
        self.assertIsNone(self.hint('Tisch', 'm'))

    def test_word_that_is_not_a_compound(self):
        # die Antwort кончается на «Wort», но словари не называют её сложным словом
        h = self.hint('Antwort', 'f')
        self.assertTrue(h is None or h['rule'] != 'compound')


class PluralType(unittest.TestCase):
    def test_types_like_the_exercise(self):
        pairs = {('Tisch', 'Tische'): '-e', ('Bus', 'Busse'): '-e', ('Ergebnis', 'Ergebnisse'): '-e',
                 ('Zahn', 'Zähne'): '¨-e', ('Baum', 'Bäume'): '¨-e', ('Kind', 'Kinder'): '-er',
                 ('Haus', 'Häuser'): '¨-er', ('Lampe', 'Lampen'): '-(e)n', ('Frau', 'Frauen'): '-(e)n',
                 ('Lehrerin', 'Lehrerinnen'): '-(e)n', ('Auto', 'Autos'): '-s', ('Lehrer', 'Lehrer'): '—',
                 ('Apfel', 'Äpfel'): '¨', ('Museum', 'Museen'): None, ('Werkstatt', 'Werkstätten'): None}
        for (lemma, form), t in pairs.items():
            self.assertEqual(hints.plural_type(lemma, form), t, lemma)


class PluralChoice(unittest.TestCase):
    def hint(self, lemma, gender, plural, compound=None):
        rules, stats, heads, _ = REAL
        w = {'lemma': lemma, 'gender': [gender], 'plural': [plural], 'compound': compound}
        return hints.hint(w, 'plural', rules, stats, heads)

    def test_suffix(self):
        self.assertEqual(self.hint('Zeitung', 'f', 'Zeitungen'), {'rule': 'pl-ung', 'ok': True, 'head': None})
        self.assertEqual(self.hint('Mädchen', 'n', 'Mädchen'), {'rule': 'pl-chen', 'ok': True, 'head': None})

    def test_gender_and_ending(self):
        # die Lampe: -e у женского рода надёжнее, чем -e вообще и чем «die → -(e)n»
        self.assertEqual(self.hint('Lampe', 'f', 'Lampen'), {'rule': 'pl-e-f', 'ok': True, 'head': None})
        self.assertEqual(found(self.hint('Lehrerin', 'f', 'Lehrerinnen'))['rule'], 'pl-in')
        self.assertEqual(self.hint('Lehrer', 'm', 'Lehrer'), {'rule': 'pl-er-mn', 'ok': True, 'head': None})
        self.assertEqual(found(self.hint('Kartoffel', 'f', 'Kartoffeln'))['rule'], 'pl-el-f')

    def test_compound(self):
        self.assertEqual(self.hint('Kinderzimmer', 'n', 'Kinderzimmer'), {'rule': 'pl-compound', 'ok': True, 'head': 'Zimmer'})

    def test_exception_is_named(self):
        self.assertEqual(self.hint('Hand', 'f', 'Hände'), {'rule': 'pl-f', 'ok': False, 'head': None})
        self.assertEqual(self.hint('Käse', 'm', 'Käse'), {'rule': 'pl-e', 'ok': False, 'head': None})
        self.assertEqual(self.hint('Garten', 'm', 'Gärten'), {'rule': 'pl-en', 'ok': False, 'head': None})

    def test_weak_rule_gives_no_hint(self):
        # «der → -e» верно у четверти слов мужского рода: подсказкой не показываем (hints.MIN_SHARE)
        self.assertIsNone(self.hint('Tisch', 'm', 'Tische'))
        self.assertIsNone(self.hint('Rucksack', 'm', 'Rucksäcke'))
        self.assertIsNone(self.hint('Mann', 'm', 'Männer'))
        self.assertIsNone(self.hint('Muskel', 'm', 'Muskeln'))
        # правила сильнее порога остаются, и их исключения тоже
        self.assertEqual(found(self.hint('Lehrer', 'm', 'Lehrer'))['rule'], 'pl-er-mn')
        self.assertEqual(found(self.hint('Junge', 'm', 'Jungen'))['rule'], 'pl-e')
        self.assertEqual(self.hint('Charakter', 'm', 'Charaktere'), {'rule': 'pl-er-mn', 'ok': False, 'head': None})

    def test_no_rule_no_hint(self):
        # у среднего рода общего правила нет: источники говорят -er, а не -e
        self.assertIsNone(self.hint('Regal', 'n', 'Regale'))

    def test_form_outside_types_has_no_hint(self):
        self.assertIsNone(self.hint('Museum', 'n', 'Museen'))


class PresentChoice(unittest.TestCase):
    """Окончание Präsens: подсказка по лицу (pres:2s), форма кончается окончанием правила."""
    def hint(self, lemma, pres, past, pp, p):
        rules, stats, heads, _ = REAL
        w = {'lemma': lemma, 'pres': [[x] for x in pres], 'past': [[], [], [past], [], [], []], 'pp': [pp]}
        return hints.hint(w, f'pres:{p}', rules, stats, heads)

    FAHREN = ('fahren', ['fahre', 'fährst', 'fährt', 'fahren', 'fahrt', 'fahren'], 'fuhr', 'gefahren')

    def test_regular_and_vowel_change(self):
        self.assertEqual(self.hint('lernen', ['lerne', 'lernst', 'lernt', 'lernen', 'lernt', 'lernen'], 'lernte', 'gelernt', '3s'),
                         {'rule': 'pres-3s', 'ok': True, 'head': None})
        # смена гласной окончание не меняет: fährst — -st
        self.assertEqual(self.hint(*self.FAHREN, '2s'), {'rule': 'pres-2s', 'ok': True, 'head': None})

    def test_separable_form_without_particle(self):
        self.assertTrue(found(self.hint('aufstehen', ['stehe auf', 'stehst auf', 'steht auf', 'stehen auf', 'steht auf', 'stehen auf'],
                                        'stand auf', 'aufgestanden', '2s'))['ok'])

    def test_sibilant_stem_is_one_rule(self):
        # основа на s, ß, z, x: du = er, окончание -t — подправило, одно у всех (liest и heißt не расходятся)
        for lemma, f, past in (('heißen', 'heißt', 'hieß'), ('lesen', 'liest', 'las'), ('sitzen', 'sitzt', 'saß'),
                               ('mixen', 'mixt', 'mixte'), ('reisen', 'reist', 'reiste')):
            self.assertEqual(self.hint(lemma, [lemma[:-1], f, f, lemma, f, lemma], past, 'ge' + f, '2s'),
                             {'rule': 'pres-2s-sibilant', 'ok': True, 'head': None}, lemma)

    def test_sibilant_stems_in_the_base_share_one_flag(self):
        # все глаголы базы с du = er на -t и основой на s, ß, z, x: одна подсказка и один флаг
        rules, stats, heads, _ = REAL
        seen = set()
        for w in wordfiles.load('verbs'):
            p = w['pres']
            if w.get('level') and p[1] and p[1][0] == p[2][0] and p[1][0].split()[0].endswith('t') and hints.stem_ends(w['lemma'], 'sßzx'):
                h = hints.hint(w, 'pres:2s', rules, stats, heads)
                if h:
                    seen.add((h['rule'], h['ok']))
        self.assertEqual(seen, {('pres-2s-sibilant', True)})

    def test_exception_is_named(self):
        self.assertFalse(found(self.hint('wandern', ['wandere', 'wanderst', 'wandert', 'wandern', 'wandert', 'wandern'],
                                         'wanderte', 'gewandert', '1p'))['ok'])

    def test_irregular_has_no_hint(self):
        self.assertIsNone(self.hint('sein', ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'], 'war', 'gewesen', '2s'))
        self.assertIsNone(self.hint('können', ['kann', 'kannst', 'kann', 'können', 'könnt', 'können'], 'konnte', 'gekonnt', '2s'))

    def test_noun_has_no_present(self):
        rules, stats, heads, _ = REAL
        self.assertIsNone(hints.hint({'lemma': 'Tisch', 'gender': ['m'], 'plural': ['Tische']}, 'pres:2s', rules, stats, heads))


class ImperativeChoice(unittest.TestCase):
    """Imperativ: подсказка по лицу (imp:du) — отношение к форме Präsens."""
    def hint(self, lemma, pres, imp, p):
        rules, stats, heads, _ = REAL
        w = {'lemma': lemma, 'pres': [[x] for x in pres], 'imp': imp}
        return hints.hint(w, f'imp:{p}', rules, stats, heads)

    FAHREN = ('fahren', ['fahre', 'fährst', 'fährt', 'fahren', 'fahrt', 'fahren'], [['fahr', 'fahre'], ['fahrt'], ['fahren Sie']])
    GEBEN = ('geben', ['gebe', 'gibst', 'gibt', 'geben', 'gebt', 'geben'], [['gib'], ['gebt'], ['geben Sie']])

    def test_du_without_st_keeps_e_to_i(self):
        self.assertEqual(self.hint(*self.GEBEN, 'du'), {'rule': 'imp-du', 'ok': True, 'head': None})
        for lemma, pres, imp in (('lesen', ['lese', 'liest', 'liest', 'lesen', 'lest', 'lesen'], 'lies'),
                                 ('arbeiten', ['arbeite', 'arbeitest', 'arbeitet', 'arbeiten', 'arbeitet', 'arbeiten'], 'arbeite'),
                                 ('sammeln', ['sammle', 'sammelst', 'sammelt', 'sammeln', 'sammelt', 'sammeln'], 'sammle'),
                                 ('aufstehen', ['stehe auf', 'stehst auf', 'steht auf', 'stehen auf', 'steht auf', 'stehen auf'], 'steh auf')):
            self.assertEqual(self.hint(lemma, pres, [[imp], [pres[4]], ['x']], 'du'), {'rule': 'imp-du', 'ok': True, 'head': None}, lemma)

    def test_umlaut_goes_away(self):
        self.assertEqual(self.hint(*self.FAHREN, 'du'), {'rule': 'imp-du-umlaut', 'ok': True, 'head': None})
        # ü, которое есть и у ich (überfahre), не умлаут Präsens
        self.assertEqual(found(self.hint('überholen', ['überhole', 'überholst', 'überholt', 'überholen', 'überholt', 'überholen'],
                                         [['überhol'], ['überholt'], ['überholen Sie']], 'du'))['rule'], 'imp-du')

    def test_ihr_and_sie(self):
        self.assertEqual(self.hint(*self.FAHREN, 'ihr'), {'rule': 'imp-ihr', 'ok': True, 'head': None})
        self.assertEqual(self.hint(*self.FAHREN, 'Sie'), {'rule': 'imp-sie', 'ok': True, 'head': None})
        self.assertTrue(found(self.hint('aufstehen', ['stehe auf', 'stehst auf', 'steht auf', 'stehen auf', 'steht auf', 'stehen auf'],
                                        [['steh auf'], ['steht auf'], ['stehen Sie auf']], 'Sie'))['ok'])

    def test_exceptions_named_by_sources(self):
        self.assertFalse(found(self.hint('sein', ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'], [['sei'], ['seid'], ['seien Sie']], 'du'))['ok'])
        self.assertFalse(found(self.hint('sein', ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'], [['sei'], ['seid'], ['seien Sie']], 'Sie'))['ok'])
        self.assertFalse(found(self.hint('werden', ['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden'], [['werde'], ['werdet'], ['werden Sie']], 'du'))['ok'])

    def test_no_imperative_no_hint(self):
        self.assertIsNone(self.hint('können', ['kann', 'kannst', 'kann', 'können', 'könnt', 'können'], [[], [], []], 'du'))


class PerfektChoice(unittest.TestCase):
    """Perfekt: подсказки aux, pp (слабый или сильный — по Präteritum) и ge (без ge, приставка перед ge)."""
    def hint(self, lemma, er, past, pp, aux, name, ich=None):
        rules, stats, heads, _ = REAL
        pres = [[ich or 'ich-form'], [], [er], [], [], []]
        w = {'lemma': lemma, 'pres': pres, 'past': [[], [], [past], [], [], []], 'pp': pp, 'aux': aux}
        return hints.hint(w, f'perf:{name}', rules, stats, heads)

    MACHEN = ('machen', 'macht', 'machte', ['gemacht'], ['haben'])
    GEHEN = ('gehen', 'geht', 'ging', ['gegangen'], ['sein'])
    AUFSTEHEN = ('aufstehen', 'steht auf', 'stand auf', ['aufgestanden'], ['sein'])
    BESUCHEN = ('besuchen', 'besucht', 'besuchte', ['besucht'], ['haben'])

    def test_haben_and_sein(self):
        self.assertEqual(self.hint(*self.MACHEN, 'aux'), {'rule': 'aux-haben', 'ok': True, 'head': None})
        self.assertFalse(found(self.hint(*self.GEHEN, 'aux'))['ok'])

    def test_weak_from_er_form(self):
        self.assertEqual(self.hint(*self.MACHEN, 'pp'), {'rule': 'pp-weak', 'ok': True, 'head': None})
        self.assertTrue(found(self.hint('arbeiten', 'arbeitet', 'arbeitete', ['gearbeitet'], ['haben'], 'pp'))['ok'])
        self.assertTrue(found(self.hint('aufräumen', 'räumt auf', 'räumte auf', ['aufgeräumt'], ['haben'], 'pp'))['ok'])

    def test_strong_and_mixed(self):
        self.assertEqual(self.hint(*self.GEHEN, 'pp'), {'rule': 'pp-strong', 'ok': True, 'head': None})
        self.assertIsNone(self.hint('bringen', 'bringt', 'brachte', ['gebracht'], ['haben'], 'pp'))

    def test_prefix(self):
        self.assertEqual(self.hint(*self.AUFSTEHEN, 'ge'), {'rule': 'pp-sep', 'ok': True, 'head': None})
        self.assertEqual(self.hint(*self.BESUCHEN, 'ge'), {'rule': 'pp-noge', 'ok': True, 'head': None})
        # слабый без ge — только правило ge
        self.assertIsNone(self.hint(*self.BESUCHEN, 'pp'))
        self.assertEqual(found(self.hint('studieren', 'studiert', 'studierte', ['studiert'], ['haben'], 'ge'))['rule'], 'pp-noge')
        self.assertEqual(found(self.hint('anerkennen', 'erkennt an', 'erkannte an', ['anerkannt'], ['haben'], 'ge'))['rule'], 'pp-noge')
        self.assertIsNone(self.hint(*self.MACHEN, 'ge'))
        self.assertIsNone(self.hint('beten', 'betet', 'betete', ['gebetet'], ['haben'], 'ge'))

    def test_ersatzinfinitiv_and_modal(self):
        self.assertTrue(found(self.hint('sehen', 'sieht', 'sah', ['gesehen', 'sehen'], ['haben'], 'pp'))['ok'])
        self.assertIsNone(self.hint('können', 'kann', 'konnte', ['gekonnt', 'können'], ['haben'], 'aux', ich='kann'))

    def test_perfekt_rules_need_perf_condition(self):
        def bad(rules, stats, sources):
            rule(rules, 'pp-weak')['when'] = {'class': 'weak'}
        self.assertIn('rule-schema', run(bad))


if __name__ == '__main__':
    unittest.main()
