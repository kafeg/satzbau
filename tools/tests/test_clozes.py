#!/usr/bin/env python3
"""Тесты фразы для пропуска рода, множественного, Präsens и Imperativ по лицу, Perfekt (tools/lib/clozes.py) и примера в разборе (tools/lib/examples.py).

  python3 -I tools/tests/test_clozes.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
import clozes, examples, srcs  # noqa: E402

LAMPE = {'id': 'n:Lampe', 'lemma': 'Lampe', 'gender': ['f']}
TISCH = {'id': 'n:Tisch', 'lemma': 'Tisch', 'gender': ['m']}


def s(*tok, ru: str | None = 'Лампа погасла.', ru_by: str | None = 'tatoeba:1'):
    return {'tok': [list(t) for t in tok], 'ru': ru, 'ru_by': ru_by}


ART = ('Die', 'der', 'DET', 'Case=Nom|Gender=Fem|Number=Sing', None)
NOUN = ('Lampe', 'Lampe', 'NOUN', 'Case=Nom|Gender=Fem|Number=Sing', 'n:Lampe')
END = ('.', '--', 'PUNCT', '', None)


class Gap(unittest.TestCase):
    def test_article_first(self):
        self.assertEqual(clozes.gender_gap(LAMPE, s(ART, NOUN, ('ging', 'gehen', 'VERB', '', None), END)), 0)

    def test_wrong_article_is_not_gender(self):
        # «Der Lampe» — дательный: артикль не равен роду
        der = ('Der', 'der', 'DET', 'Case=Dat|Gender=Fem|Number=Sing', None)
        self.assertIsNone(clozes.gender_gap(LAMPE, s(der, NOUN, END, END)))

    def test_plural_is_not_gender(self):
        tische = ('Tische', 'Tisch', 'NOUN', 'Case=Nom|Gender=Masc|Number=Plur', 'n:Tisch')
        self.assertIsNone(clozes.gender_gap(TISCH, s(('Die', 'der', 'DET', '', None), tische, END)))

    def test_pronoun_gives_gender_away(self):
        sie = ('sie', 'sie', 'PRON', '', None)
        self.assertIsNone(clozes.gender_gap(LAMPE, s(ART, NOUN, ('ist', 'sein', 'AUX', '', None), ('alt', 'alt', 'ADJ', '', None), (',', '--', 'PUNCT', '', None), sie, END)))

    def test_relative_pronoun_gives_gender_away(self):
        die = ('die', 'der', 'PRON', 'PronType=Rel', None)
        self.assertIsNone(clozes.gender_gap(LAMPE, s(ART, NOUN, (',', '--', 'PUNCT', '', None), die, END)))

    def test_word_again_gives_gender_away(self):
        self.assertIsNone(clozes.gender_gap(LAMPE, s(ART, NOUN, ('und', 'und', 'CCONJ', '', None), ART, NOUN, END)))

    def test_pronoun_with_gender_gives_gender_away(self):
        # «Der Schreibtisch ist meiner.» — meiner мужского рода
        meiner = ('meiner', 'meiner', 'PRON', 'Case=Nom|Gender=Masc|Number=Sing|Poss=Yes', None)
        self.assertIsNone(clozes.gender_gap(LAMPE, s(ART, NOUN, ('ist', 'sein', 'AUX', '', None), meiner, END)))

    def test_same_lemma_other_entry_gives_gender_away(self):
        # «Die Kiwi ist eine Frucht, der Kiwi ist ein Vogel.» — второе Kiwi привязано к другой записи
        other = ('Lampe', 'Lampe', 'NOUN', '', 'n:Lampe:2')
        self.assertIsNone(clozes.gender_gap(LAMPE, s(ART, NOUN, (',', '--', 'PUNCT', '', None), other, END)))

    def test_tatoeba_first(self):
        gen = dict(s(ART, NOUN, END), id='g:1')
        tat = dict(s(ART, NOUN, ('ging', 'gehen', 'VERB', '', None), ('aus', 'aus', 'ADP', '', None), END), id='t:1')
        self.assertLess(clozes.rank(tat), clozes.rank(gen))

    def test_two_genders_skip(self):
        kilo = {'id': 'n:Kilo', 'lemma': 'Kilo', 'gender': ['n', 'm']}
        self.assertIsNone(clozes.gender_gap(kilo, s(('Das', 'der', 'DET', '', None), ('Kilo', 'Kilo', 'NOUN', '', 'n:Kilo'), END)))

    def test_simpler_first(self):
        # A1 получает «Der Weg ist lang», а не «Der Weg windet sich wie ein Eidechsenschwanz»
        freq = {'v:sein': 100, 'v:winden': 9000}
        easy = s(ART, NOUN, ('ist', 'sein', 'VERB', '', 'v:sein'), ('lang', 'lang', 'ADJ', '', None), END)
        hard = s(ART, NOUN, ('windet', 'winden', 'VERB', '', 'v:winden'), END)
        self.assertLess(clozes.rank(easy, freq, 'n:Lampe'), clozes.rank(hard, freq, 'n:Lampe'))
        # само спрашиваемое слово простоту не решает
        self.assertEqual(clozes.rank(s(ART, NOUN, END), {}, 'n:Lampe')[2], 0)

    def test_human_russian_before_english(self):
        en_only = dict(s(ART, NOUN, END, ru=None, ru_by=None), id='t:2')
        llm_ru = s(ART, NOUN, ('ging', 'gehen', 'VERB', '', None), END, ru_by='llm:x')
        human = s(ART, NOUN, ('ging', 'gehen', 'VERB', '', None), ('aus', 'aus', 'ADP', '', None), END)
        self.assertLess(clozes.rank(human), clozes.rank(llm_ru))
        self.assertLess(clozes.rank(llm_ru), clozes.rank(en_only))

    def test_simple_for_level_before_human_translation(self):
        # Weg (A1): простая фраза с переводом LLM лучше перевода человека с редким словом — по порогу уровня, мягко
        freq = {'v:enden': 2000, 'n:Eidechsenschwanz': None}
        simple = s(ART, NOUN, ('endete', 'enden', 'VERB', '', 'v:enden'), END, ru_by='llm:x')
        lizard = s(ART, NOUN, ('windet', 'winden', 'VERB', '', 'v:winden'), END)
        self.assertLess(clozes.rank(simple, freq, 'n:Lampe', 8000), clozes.rank(lizard, freq, 'n:Lampe', 8000))
        # внутри ступени — по-прежнему перевод человека: 9000 и 12000 при пороге 8000 — одна ступень
        near_human = s(ART, NOUN, ('ging', 'gehen', 'VERB', '', 'v:a'), END)
        near_llm = s(ART, NOUN, ('ging', 'gehen', 'VERB', '', 'v:b'), END, ru_by='llm:x')
        self.assertLess(clozes.rank(near_human, {'v:a': 12000}, 'n:Lampe', 8000), clozes.rank(near_llm, {'v:b': 9000}, 'n:Lampe', 8000))
        self.assertEqual(clozes.limits([{'freq': f, 'level': 'A1'} for f in (1000, 2000, 3000, 8000)]), {'A1': 8000})

    def test_human_translation_first(self):
        short_llm = s(ART, NOUN, END, ru_by='llm:x')
        long_human = s(ART, NOUN, ('ging', 'gehen', 'VERB', '', None), ('aus', 'aus', 'ADP', '', None), END)
        self.assertLess(clozes.rank(long_human), clozes.rank(short_llm))


HUND = {'id': 'n:Hund', 'lemma': 'Hund', 'gender': ['m'], 'plural': ['Hunde']}
ICH = ('Ich', 'ich', 'PRON', 'Case=Nom|Number=Sing|Person=1', None)
HABE = ('habe', 'haben', 'VERB', '', None)
ZWEI = ('zwei', 'zwei', 'NUM', '', None)
HUNDE = ('Hunde', 'Hund', 'NOUN', 'Case=Acc|Gender=Masc|Number=Plur', 'n:Hund')


class PluralGap(unittest.TestCase):
    def test_plural_form_is_gap(self):
        self.assertEqual(clozes.plural_gap(HUND, s(ICH, HABE, ZWEI, HUNDE, END)), 3)
        self.assertEqual(clozes.GAPS['plural'], ('noun', clozes.plural_gap))

    def test_singular_is_not_plural(self):
        hund = ('Hund', 'Hund', 'NOUN', 'Case=Acc|Gender=Masc|Number=Sing', 'n:Hund')
        self.assertIsNone(clozes.plural_gap(HUND, s(ICH, HABE, ('einen', 'ein', 'DET', '', None), hund, END)))

    def test_dative_form_is_not_in_plural(self):
        # «mit Hunden» — форма не из plural, по ней тип не проверить
        hunden = ('Hunden', 'Hund', 'NOUN', 'Case=Dat|Gender=Masc|Number=Plur', 'n:Hund')
        self.assertIsNone(clozes.plural_gap(HUND, s(ICH, ('spiele', 'spielen', 'VERB', '', None), ('mit', 'mit', 'ADP', '', None), hunden, END)))

    def test_word_again_gives_form_away(self):
        hund = ('Hund', 'Hund', 'NOUN', 'Case=Nom|Gender=Masc|Number=Sing', 'n:Hund')
        self.assertIsNone(clozes.plural_gap(HUND, s(ICH, HABE, ZWEI, HUNDE, ('und', 'und', 'CCONJ', '', None), hund, END)))

    def test_compound_with_form_gives_form_away(self):
        # «Hunde … Schäferhunde»: другое слово кончается той же формой
        other = ('Schäferhunde', 'Schäferhund', 'NOUN', 'Number=Plur', 'n:Schäferhund')
        self.assertIsNone(clozes.plural_gap(HUND, s(ZWEI, HUNDE, ('und', 'und', 'CCONJ', '', None), other, END)))

    def test_verb_form_first_is_not_plural(self):
        # «Grüße deine Eltern.» — повелительное grüßen, разметка ошиблась
        gruss = {'id': 'n:Gruß', 'lemma': 'Gruß', 'gender': ['m'], 'plural': ['Grüße']}
        gruesse = ('Grüße', 'Gruß', 'NOUN', 'Case=Acc|Number=Plur', 'n:Gruß')
        tok = s(gruesse, ('deine', 'dein', 'DET', '', None), ('Eltern', 'Eltern', 'NOUN', 'Number=Plur', None), END)
        verbs = clozes.verb_forms({'lemma': 'grüßen', 'pres': [['grüße']], 'imp': [['grüß', 'grüße']]})
        self.assertIsNone(clozes.plural_gap(gruss, tok, verbs))
        self.assertEqual(clozes.plural_gap(gruss, tok), 0)

    def test_singular_article_before_form(self):
        ein = ('ein', 'ein', 'DET', 'Case=Nom|Gender=Masc|Number=Sing', None)
        self.assertIsNone(clozes.plural_gap(HUND, s(('Das', 'der', 'PRON', '', None), ('ist', 'sein', 'AUX', '', None), ein, HUNDE, END)))

    def test_participle_first_is_not_plural(self):
        # «Gefahren bin ich.» — Partizip II от fahren, разметка приняла за мн. ч. от Gefahr
        gefahr = {'id': 'n:Gefahr', 'lemma': 'Gefahr', 'gender': ['f'], 'plural': ['Gefahren']}
        tok = s(('Gefahren', 'Gefahr', 'NOUN', 'Case=Nom|Number=Plur', 'n:Gefahr'), ('bin', 'sein', 'AUX', '', None), ICH, END)
        verbs = clozes.verb_forms({'lemma': 'fahren', 'pres': [['fahre']], 'imp': [['fahr']], 'past': [[], [], ['fuhr'], [], [], []], 'pp': ['gefahren']})
        self.assertIsNone(clozes.plural_gap(gefahr, tok, verbs))
        # после кавычки — тоже начало: «„Gefahren?“»
        quote = ('„', '--', 'PUNCT', '', None)
        self.assertIsNone(clozes.plural_gap(gefahr, s(ICH, ('sagte', 'sagen', 'VERB', '', None), quote, tok['tok'][0], END), verbs))

    def test_only_main_form(self):
        # Praxis: Praxen, Praktiken — разбор и правило по первой форме, вторая в пропуске им бы противоречила
        praxis = {'id': 'n:Praxis', 'lemma': 'Praxis', 'gender': ['f'], 'plural': ['Praxen', 'Praktiken']}
        prakt = ('Praktiken', 'Praxis', 'NOUN', 'Case=Acc|Number=Plur', 'n:Praxis')
        self.assertIsNone(clozes.plural_gap(praxis, s(ICH, ('kenne', 'kennen', 'VERB', '', None), prakt, END)))

    def test_form_same_as_lemma_needs_plural_word_before(self):
        fenster = {'id': 'n:Fenster', 'lemma': 'Fenster', 'gender': ['n'], 'plural': ['Fenster']}
        f = ('Fenster', 'Fenster', 'NOUN', 'Case=Nom|Number=Plur', 'n:Fenster')
        # «Fenster oder Gang?» — что это мн. ч., видит только разметка
        self.assertIsNone(clozes.plural_gap(fenster, s(f, ('oder', 'oder', 'CCONJ', '', None), ('Gang', 'Gang', 'NOUN', '', None), END)))
        die = ('Die', 'der', 'DET', 'Case=Nom|Definite=Def|Number=Plur|PronType=Art', None)
        self.assertEqual(clozes.plural_gap(fenster, s(die, f, ('sind', 'sein', 'AUX', '', None), ('offen', 'offen', 'ADJ', '', None), END)), 1)
        self.assertEqual(clozes.plural_gap(fenster, s(ICH, HABE, ZWEI, f, END)), 3)

    def test_plural_word_before_must_agree_in_case(self):
        # «Überall hier fahren alle Ski.» — alle подлежащее (Nom), Ski — дополнение (Acc): мн. ч. у Ski не видно
        ski = {'id': 'n:Ski', 'lemma': 'Ski', 'gender': ['m'], 'plural': ['Ski']}
        alle = ('alle', 'aller', 'DET', 'Case=Nom|Gender=Masc|Number=Plur|PronType=Ind', None)
        tok = ('Ski', 'Ski', 'NOUN', 'Case=Acc|Gender=Masc|Number=Plur', 'n:Ski')
        fahren = ('fahren', 'fahren', 'VERB', 'Mood=Ind|Number=Plur|Person=3|Tense=Pres|VerbForm=Fin', None)
        self.assertIsNone(clozes.plural_gap(ski, s(('hier', 'hier', 'ADV', '', None), fahren, alle, tok, END)))
        meine = ('meine', 'mein', 'DET', 'Case=Acc|Number=Plur|Poss=Yes', None)
        self.assertEqual(clozes.plural_gap(ski, s(ICH, HABE, meine, tok, END)), 3)

    def test_no_plural_no_gap(self):
        obst = {'id': 'n:Obst', 'lemma': 'Obst', 'gender': ['n'], 'plural': []}
        self.assertIsNone(clozes.plural_gap(obst, s(ICH, HABE, ('Obst', 'Obst', 'NOUN', 'Number=Sing', 'n:Obst'), END)))


FAHREN = {'id': 'v:fahren', 'lemma': 'fahren', 'sep': False,
          'pres': [['fahre'], ['fährst'], ['fährt'], ['fahren'], ['fahrt'], ['fahren']]}
FIN = 'Mood=Ind|Number={n}|Person={p}|Tense=Pres|VerbForm=Fin'


def verb(text, p='2', n='Sing', ref='v:fahren'):
    return (text, 'fahren', 'VERB', FIN.format(p=p, n=n), ref)


def pron(text, p='2', n='Sing'):
    return (text, text.lower(), 'PRON', f'Case=Nom|Number={n}|Person={p}|PronType=Prs', None)


AUTO = ('Auto', 'Auto', 'NOUN', 'Case=Acc|Gender=Neut|Number=Sing', 'n:Auto')
Q = ('?', '--', 'PUNCT', '', None)


class PresGap(unittest.TestCase):
    gap = staticmethod(lambda p, w, sent: clozes.GAPS[f'pres:{p}'][1](w, sent))

    def test_person_seen_by_pronoun(self):
        # «Fährst du Auto?» — пропуск в начале, лицо видно по du
        self.assertEqual(clozes.GAPS['pres:2s'][0], 'verb')
        self.assertEqual(self.gap('2s', FAHREN, s(verb('Fährst'), pron('du'), AUTO, Q)), 0)
        self.assertEqual(self.gap('3s', FAHREN, s(pron('Er', '3'), verb('fährt', '3'), AUTO, END)), 1)

    def test_other_person_no_gap(self):
        self.assertIsNone(self.gap('3s', FAHREN, s(verb('Fährst'), pron('du'), AUTO, Q)))

    def test_no_pronoun_no_gap(self):
        # «Tom fährt Auto.» — лицо видно только по форме
        self.assertIsNone(self.gap('3s', FAHREN, s(('Tom', 'Tom', 'PROPN', '', None), verb('fährt', '3'), AUTO, END)))

    def test_sie_is_ambiguous(self):
        # sie — и она (fährt), и они (fahren); Sie в начале предложения — тоже
        self.assertIsNone(self.gap('3s', FAHREN, s(pron('sie', '3'), verb('fährt', '3'), AUTO, END)))
        self.assertIsNone(self.gap('3p', FAHREN, s(pron('Sie', '3', 'Plur'), verb('fahren', '3', 'Plur'), AUTO, END)))
        tok = s(('Gut', 'gut', 'ADJ', '', None), END, pron('Sie', '3', 'Plur'), verb('fahren', '3', 'Plur'), AUTO, END)
        self.assertIsNone(self.gap('3p', FAHREN, tok))
        self.assertEqual(self.gap('3p', FAHREN, s(verb('Fahren', '3', 'Plur'), pron('Sie', '3', 'Plur'), AUTO, Q)), 0)

    def test_imperative_is_not_present(self):
        # «Fahren Sie langsam!», «Fahren wir!» — разметка ставит Präsens, а это Imperativ
        slow = ('langsam', 'langsam', 'ADV', '', None)
        self.assertIsNone(self.gap('3p', FAHREN, s(verb('Fahren', '3', 'Plur'), pron('Sie', '3', 'Plur'), slow, ('!', '--', 'PUNCT', '', None))))
        self.assertIsNone(self.gap('1p', FAHREN, s(('Ja', 'ja', 'ADV', '', None), (',', '--', 'PUNCT', '', None), verb('fahren', '1', 'Plur'), pron('wir', '1', 'Plur'), END)))
        # инверсия после наречия — не Imperativ: «Morgen fahren wir.»
        self.assertEqual(self.gap('1p', FAHREN, s(('Morgen', 'morgen', 'ADV', '', None), verb('fahren', '1', 'Plur'), pron('wir', '1', 'Plur'), END)), 1)

    def test_form_given_away(self):
        # «Fährst du oder fährt er?» — другой токен — форма того же глагола
        tok = s(verb('Fährst'), pron('du'), ('oder', 'oder', 'CCONJ', '', None), ('fährt', 'fahren', 'VERB', FIN.format(p='3', n='Sing'), None), pron('er', '3'), Q)
        self.assertIsNone(self.gap('2s', FAHREN, tok))

    def test_form_must_be_of_the_word(self):
        # разметка сказала 2 л., а токен — не форма du из записи
        self.assertIsNone(self.gap('2s', FAHREN, s(verb('Fahrt'), pron('du'), AUTO, Q)))

    def test_modal_and_aux(self):
        # «Kannst du schwimmen?» — модальный размечен AUX; «Bist du müde?» — sein
        koennen = {'id': 'v:können', 'lemma': 'können', 'sep': False, 'pres': [['kann'], ['kannst'], ['kann'], ['können'], ['könnt'], ['können']]}
        kannst = ('Kannst', 'können', 'AUX', FIN.format(p='2', n='Sing'), 'v:können')
        self.assertEqual(self.gap('2s', koennen, s(kannst, pron('du'), ('schwimmen', 'schwimmen', 'VERB', 'VerbForm=Inf', None), Q)), 0)

    def test_man_and_es(self):
        self.assertEqual(self.gap('3s', FAHREN, s(('Hier', 'hier', 'ADV', '', None), verb('fährt', '3'), pron('man', '3'), ('langsam', 'langsam', 'ADV', '', None), END)), 1)
        self.assertEqual(self.gap('3s', FAHREN, s(pron('Es', '3'), verb('fährt', '3'), ('gut', 'gut', 'ADV', '', None), END)), 1)

    def test_pronoun_not_nominative(self):
        # «Wann sehen wir Sie?» — Sie здесь дополнение (Acc); рядом с глаголом — wir, лицо 1p, не 3p
        sehen = {'id': 'v:sehen', 'lemma': 'sehen', 'sep': False, 'pres': [['sehe'], ['siehst'], ['sieht'], ['sehen'], ['seht'], ['sehen']]}
        tok = s(('Morgen', 'morgen', 'ADV', '', None), ('sehen', 'sehen', 'VERB', FIN.format(p='3', n='Plur'), 'v:sehen'),
                ('Sie', 'sie', 'PRON', 'Case=Acc|Number=Plur|Person=3|PronType=Prs', None), ('dort', 'dort', 'ADV', '', None), END)
        self.assertIsNone(self.gap('3p', sehen, tok))

    def test_bitte_before_verb_is_imperative(self):
        # «Bitte fahren Sie langsam.» — Imperativ Sie, хотя без «!»
        bitte = ('Bitte', 'bitte', 'ADV', '', None)
        tok = s(bitte, verb('fahren', '3', 'Plur'), pron('Sie', '3', 'Plur'), ('langsam', 'langsam', 'ADV', '', None), END)
        self.assertIsNone(self.gap('3p', FAHREN, tok))

    def test_separable_stem_and_prefix(self):
        # «Er steht auf.» — пропуск — основа, приставка — вторая часть рамки в конце предложения
        auf = dict(FAHREN, id='v:aufstehen', lemma='aufstehen', sep=True,
                   pres=[['stehe auf'], ['stehst auf'], ['steht auf'], ['stehen auf'], ['steht auf'], ['stehen auf']])
        steht = ('steht', 'aufstehen', 'VERB', FIN.format(p='3', n='Sing'), 'v:aufstehen')
        prt = ('auf', 'auf', 'ADP', '', None)
        tok = s(pron('Er', '3'), steht, prt, END)
        self.assertEqual(self.gap('3s', auf, tok), 1)
        self.assertEqual(clozes.second(auf, tok['tok'], 1), 2)
        # приставки нет (придаточное, ошибка разметки) или она не в конце — фраза не годится
        self.assertIsNone(self.gap('3s', auf, s(pron('Er', '3'), steht, END)))
        self.assertIsNone(self.gap('3s', auf, s(pron('Er', '3'), steht, prt, ('früh', 'früh', 'ADV', '', None), END)))
        # форма целиком в одном токене — придаточное «…, weil er aufsteht»
        whole = ('aufsteht', 'aufstehen', 'VERB', FIN.format(p='3', n='Sing'), 'v:aufstehen')
        self.assertIsNone(self.gap('3s', auf, s(pron('er', '3'), whole, END)))

    def test_modal_infinitive_part(self):
        # у модального вторая часть — инфинитив в конце; нет его — фраза годится, второй части нет
        koennen = {'id': 'v:können', 'lemma': 'können', 'sep': False, 'pres': [['kann'], ['kannst'], ['kann'], ['können'], ['könnt'], ['können']]}
        kannst = ('kannst', 'können', 'AUX', FIN.format(p='2', n='Sing'), 'v:können')
        gehen = ('gehen', 'gehen', 'VERB', 'VerbForm=Inf', None)
        tok = s(pron('Du', '2'), kannst, gehen, END)
        self.assertEqual(self.gap('2s', koennen, tok), 1)
        self.assertEqual(clozes.second(koennen, tok['tok'], 1), 2)
        self.assertIsNone(clozes.second(koennen, s(pron('Du', '2'), kannst, ('das', 'das', 'PRON', '', None), END)['tok'], 1))
        # у обычного глагола второй части нет
        self.assertIsNone(clozes.second(FAHREN, tok['tok'], 1))
        self.assertTrue(clozes.modal(koennen))
        self.assertFalse(clozes.modal(FAHREN))


IMP_FAHREN = dict(FAHREN, imp=[['fahr', 'fahre'], ['fahrt'], ['fahren Sie']], past=[[], [], ['fuhr'], [], [], []], pp=['gefahren'])
EXCL = ('!', '--', 'PUNCT', '', None)
LANGSAM = ('langsam', 'langsam', 'ADV', '', None)


def imp(text, mood='Imp', ref='v:fahren'):
    return (text, 'fahren', 'VERB', f'Mood={mood}|VerbForm=Fin', ref)


class ImpGap(unittest.TestCase):
    gap = staticmethod(lambda p, w, sent: clozes.GAPS[f'imp:{p}'][1](w, sent))

    def test_verb_first_with_form_of_the_person(self):
        self.assertEqual(clozes.GAPS['imp:du'][0], 'verb')
        self.assertEqual(self.gap('du', IMP_FAHREN, s(imp('Fahr'), LANGSAM, EXCL)), 0)
        self.assertEqual(self.gap('du', IMP_FAHREN, s(imp('Fahre'), LANGSAM, EXCL)), 0)
        self.assertEqual(self.gap('ihr', IMP_FAHREN, s(imp('Fahrt', 'Ind'), LANGSAM, EXCL)), 0)
        self.assertIsNone(self.gap('du', IMP_FAHREN, s(imp('Fahrt'), LANGSAM, EXCL)))
        # после bitte в начале — тоже первым
        self.assertEqual(self.gap('du', IMP_FAHREN, s(('Bitte', 'bitte', 'ADV', '', None), imp('fahr'), LANGSAM, EXCL)), 1)

    def test_sie_right_after_the_verb(self):
        sie = pron('Sie', '3', 'Plur')
        self.assertEqual(self.gap('Sie', IMP_FAHREN, s(imp('Fahren', 'Ind'), sie, LANGSAM, EXCL)), 0)
        self.assertIsNone(self.gap('Sie', IMP_FAHREN, s(imp('Fahren', 'Ind'), LANGSAM, EXCL)))
        # вопрос — не Imperativ
        self.assertIsNone(self.gap('Sie', IMP_FAHREN, s(imp('Fahren', 'Ind'), sie, LANGSAM, Q)))

    def test_after_opening_quote_not_closing(self):
        q = ('"', '--', 'PUNCT', '', None)
        self.assertEqual(self.gap('du', IMP_FAHREN, s(q, imp('Fahr'), LANGSAM, EXCL, q)), 1)
        word = ('chat', 'chat', 'X', '', None)
        self.assertIsNone(self.gap('ihr', IMP_FAHREN, s(q, word, q, imp('fahrt', 'Ind'), LANGSAM, END)))

    def test_not_after_a_comma(self):
        # «Wenn …, fahrt ihr» и «Morgen fahrt ihr» — глагол второй, не Imperativ
        comma = (',', '--', 'PUNCT', '', None)
        self.assertIsNone(self.gap('ihr', IMP_FAHREN, s(('Ja', 'ja', 'ADV', '', None), comma, imp('fahrt', 'Ind'), LANGSAM, EXCL)))
        self.assertIsNone(self.gap('ihr', IMP_FAHREN, s(('Morgen', 'morgen', 'ADV', '', None), imp('fahrt', 'Ind'), LANGSAM, END)))

    def test_subject_after_is_present(self):
        # «Fahrt ihr langsam?», «Fahrt Tom …» — подлежащее сразу за глаголом
        self.assertIsNone(self.gap('ihr', IMP_FAHREN, s(imp('Fahrt', 'Ind'), pron('ihr', '2', 'Plur'), LANGSAM, END)))
        self.assertIsNone(self.gap('ihr', IMP_FAHREN, s(imp('Fahrt', 'Ind'), ('Tom', 'Tom', 'PROPN', 'Case=Nom', None), LANGSAM, END)))

    def test_other_form_gives_away(self):
        self.assertIsNone(self.gap('du', IMP_FAHREN, s(imp('Fahr'), ('und', 'und', 'CCONJ', '', None), imp('fahre'), EXCL)))

    def test_separable_needs_prefix_at_the_end(self):
        auf = {'id': 'v:aufstehen', 'lemma': 'aufstehen', 'sep': True, 'past': [[], [], ['stand auf'], [], [], []], 'pp': ['aufgestanden'],
               'pres': [['stehe auf'], ['stehst auf'], ['steht auf'], ['stehen auf'], ['steht auf'], ['stehen auf']],
               'imp': [['steh auf', 'stehe auf'], ['steht auf'], ['stehen Sie auf']]}
        steh = ('Steh', 'aufstehen', 'VERB', 'Mood=Imp|VerbForm=Fin', 'v:aufstehen')
        prt = ('auf', 'auf', 'ADP', '', None)
        tok = s(steh, prt, EXCL)
        self.assertEqual(self.gap('du', auf, tok), 0)
        self.assertEqual(clozes.second(auf, tok['tok'], 0), 1)
        self.assertIsNone(self.gap('du', auf, s(steh, EXCL)))
        # пример — тот же отбор, приставка выделена
        self.assertEqual(examples.EXAMPLES['imp:du'][1](auf, tok, frozenset()), (0, 1, 0))

    def test_no_imperative_no_gap(self):
        self.assertIsNone(self.gap('du', dict(IMP_FAHREN, imp=[[], [], []]), s(imp('Fahr'), LANGSAM, EXCL)))


def fin(text, lemma, p, ref, upos='VERB'):
    return (text, lemma, upos, f'Mood=Ind|Number={"Sing" if p[1] == "s" else "Plur"}|Person={p[0]}|Tense=Pres|VerbForm=Fin', ref)


HABEN = {'id': 'v:haben', 'lemma': 'haben', 'pres': [['habe'], ['hast'], ['hat'], ['haben'], ['habt'], ['haben']]}
ICH = ('Ich', 'ich', 'PRON', 'Case=Nom|Number=Sing|Person=1', None)


class Helper(unittest.TestCase):
    """haben, sein, werden — только в своём значении: и у фразы для пропуска, и у примера."""
    def test_perfect_is_not_haben(self):
        zu = ('zugenommen', 'zunehmen', 'VERB', 'VerbForm=Part', None)
        phrase = dict(s(ICH, fin('habe', 'haben', '1s', 'v:haben', 'AUX'), zu, END), de='Ich habe zugenommen.')
        self.assertIsNone(clozes.GAPS['pres:1s'][1](HABEN, phrase))
        self.assertIsNone(examples.EXAMPLES['pres:1s'][1](HABEN, phrase, set()))

    def test_future_is_not_werden(self):
        werden = {'id': 'v:werden', 'lemma': 'werden', 'pres': [['werde'], ['wirst'], ['wird'], ['werden'], ['werdet'], ['werden']]}
        du = ('du', 'du', 'PRON', 'Case=Nom|Number=Sing|Person=2', None)
        phrase = dict(s(('Du', 'du', 'PRON', '', None), fin('wirst', 'werden', '2s', 'v:werden', 'AUX'),
                        ('duschen', 'duschen', 'VERB', 'VerbForm=Inf', None), END), de='Du wirst duschen.')
        self.assertIsNone(examples.EXAMPLES['pres:2s'][1](werden, phrase, set()))
        self.assertIsNotNone(clozes.GAPS['pres:2s'][1](werden, s(fin('Wirst', 'werden', '2s', 'v:werden'), du, ('müde', 'müde', 'ADJ', '', None), ('?', '--', 'PUNCT', '', None))))

    def test_own_meaning_stays(self):
        hunger = ('Hunger', 'Hunger', 'NOUN', 'Number=Sing', None)
        phrase = dict(s(ICH, fin('habe', 'haben', '1s', 'v:haben'), hunger, END), de='Ich habe Hunger.')
        self.assertEqual(examples.EXAMPLES['pres:1s'][1](HABEN, phrase, set())[0], 1)


def part(text, lemma, ref):
    return (text, lemma, 'VERB', 'VerbForm=Part', ref)


GEHEN = {'id': 'v:gehen', 'lemma': 'gehen', 'sep': False, 'past': [[], [], ['ging'], [], [], []], 'pp': ['gegangen'], 'aux': ['sein'],
         'pres': [['gehe'], ['gehst'], ['geht'], ['gehen'], ['geht'], ['gehen']]}
FAHREN = {'id': 'v:fahren', 'lemma': 'fahren', 'sep': False, 'past': [[], [], ['fuhr'], [], [], []], 'pp': ['gefahren'], 'aux': ['sein', 'haben'],
          'pres': [['fahre'], ['fährst'], ['fährt'], ['fahren'], ['fahrt'], ['fahren']]}
SIND = fin('sind', 'sein', '1p', 'v:sein', 'AUX')
WIR = ('Wir', 'wir', 'PRON', 'Case=Nom|Number=Plur|Person=1', None)
NACH = ('nach', 'nach', 'ADP', '', None)
HAUSE = ('Hause', 'Haus', 'NOUN', 'Number=Sing', None)


class PerfGap(unittest.TestCase):
    """Perfekt: одна форма haben или sein в Präsens и Partizip II глагола; в главном Partizip II последний."""
    aux = staticmethod(lambda w, sent: clozes.GAPS['perf:aux'][1](w, sent))
    pp = staticmethod(lambda w, sent: clozes.GAPS['perf:pp'][1](w, sent))

    def test_main_clause(self):
        sent = s(WIR, SIND, NACH, HAUSE, part('gegangen', 'gehen', 'v:gehen'), END)
        self.assertEqual(self.aux(GEHEN, sent), 1)
        self.assertEqual(self.pp(GEHEN, sent), 4)
        # пример: aux и Partizip II выделены, по порядку во фразе
        self.assertEqual(examples.EXAMPLES['perf'][1](GEHEN, sent, frozenset()), (1, 4, 0))

    def test_participle_not_last_in_main_clause(self):
        self.assertIsNone(self.aux(GEHEN, s(WIR, SIND, part('gegangen', 'gehen', 'v:gehen'), NACH, HAUSE, END)))

    def test_subordinate_clause(self):
        weil = ('weil', 'weil', 'SCONJ', '', None)
        comma = (',', '--', 'PUNCT', '', None)
        sent = s(('Gut', 'gut', 'ADJ', '', None), comma, weil, ('wir', 'wir', 'PRON', 'Case=Nom', None), part('gegangen', 'gehen', 'v:gehen'),
                 fin('sind', 'sein', '1p', 'v:sein', 'AUX'), END)
        self.assertEqual(self.aux(GEHEN, sent), 5)

    def test_passive_and_state_are_not_perfekt(self):
        # «ist gebaut worden» — пассив; «ist gemacht» у глагола с haben — состояние
        machen = dict(GEHEN, id='v:machen', lemma='machen', pp=['gemacht'], aux=['haben'])
        es = ('Es', 'es', 'PRON', 'Case=Nom', None)
        ist = fin('ist', 'sein', '3s', 'v:sein', 'AUX')
        self.assertIsNone(self.aux(machen, s(es, ist, part('gemacht', 'machen', 'v:machen'), part('worden', 'werden', 'v:werden'), END)))
        self.assertIsNone(self.aux(machen, s(es, ist, part('gemacht', 'machen', 'v:machen'), END)))

    def test_two_aux_gap_only_main(self):
        hat = fin('hat', 'haben', '3s', 'v:haben', 'AUX')
        er = ('Er', 'er', 'PRON', 'Case=Nom', None)
        auto = ('Auto', 'Auto', 'NOUN', 'Number=Sing', None)
        sent = s(er, hat, auto, part('gefahren', 'fahren', 'v:fahren'), END)
        self.assertIsNone(self.aux(FAHREN, sent))
        self.assertEqual(self.pp(FAHREN, sent), 3)
        self.assertEqual(examples.EXAMPLES['perf'][1](FAHREN, sent, frozenset())[2], 1)

    def test_modal_and_infinitive(self):
        self.assertIsNone(self.aux(GEHEN, s(WIR, SIND, ('schwimmen', 'schwimmen', 'VERB', 'VerbForm=Inf', None),
                                             part('gegangen', 'gehen', 'v:gehen'), END)))
        kann = {'id': 'v:können', 'lemma': 'können', 'pp': ['gekonnt', 'können'], 'aux': ['haben'],
                'pres': [['kann'], ['kannst'], ['kann'], ['können'], ['könnt'], ['können']]}
        self.assertIsNone(self.aux(kann, s(ICH, fin('habe', 'haben', '1s', 'v:haben', 'AUX'), ('es', 'es', 'PRON', '', None),
                                           part('gekonnt', 'können', 'v:können'), END)))

    def test_werden_own_perfekt(self):
        werden = {'id': 'v:werden', 'lemma': 'werden', 'pp': ['geworden', 'worden'], 'aux': ['sein'],
                  'pres': [['werde'], ['wirst'], ['wird'], ['werden'], ['werdet'], ['werden']]}
        sent = s(('Er', 'er', 'PRON', 'Case=Nom', None), fin('ist', 'sein', '3s', 'v:sein', 'AUX'), ('Arzt', 'Arzt', 'NOUN', '', None),
                 part('geworden', 'werden', 'v:werden'), END)
        self.assertEqual(self.pp(werden, sent), 3)


class Example(unittest.TestCase):
    """Пример существительного: к роду — с артиклем рода перед словом; токен — не глагол в начале фразы."""
    def test_article_of_the_gender_first(self):
        find = examples.EXAMPLES['sg'][1]
        eine = ('eine', 'ein', 'DET', 'Number=Sing', None)
        der = ('der', 'der', 'DET', 'Case=Dat|Number=Sing', None)
        mit = ('mit', 'mit', 'ADP', '', None)
        good = find(LAMPE, s(ICH, ('kaufe', 'kaufen', 'VERB', '', None), eine, NOUN, END), set())
        bare = find(LAMPE, s(NOUN, ('brennt', 'brennen', 'VERB', '', None), END), set())
        dat = find(LAMPE, s(mit, der, NOUN, END), set())
        self.assertEqual([good[2], bare[2], dat[2]], [0, 2, 2])
        # ein у das Jahr род виден, но der и das не различает — после однозначного артикля
        jahr = {'id': 'n:Jahr', 'lemma': 'Jahr', 'gender': ['n']}
        tok = ('Jahr', 'Jahr', 'NOUN', 'Number=Sing', 'n:Jahr')
        self.assertEqual([find(jahr, s(('Ein', 'ein', 'DET', '', None), tok, END), set())[2],
                          find(jahr, s(('Das', 'der', 'DET', '', None), tok, END), set())[2]], [1, 0])
        self.assertLess(examples.rank(s(ICH, eine, NOUN, ('kaufe', 'kaufen', 'VERB', '', None), END, END, END), good[2], LAMPE),
                        examples.rank(s(NOUN, END), bare[2], LAMPE))

    def test_translation_shows_the_meaning(self):
        # пример показывает значение карточки: перевод фразы называет перевод слова — раньше, чем короче
        geben = {'id': 'v:geben', 'lemma': 'geben', 'ru': 'давать', 'en': 'give'}
        gibt = ('gibt', 'geben', 'VERB', '', 'v:geben')
        odd = s(gibt, ('es', 'es', 'PRON', '', None), ('uns', 'wir', 'PRON', '', None), END, ru='Мы существуем?')
        good = s(('Er', 'er', 'PRON', '', None), gibt, ('mir', 'ich', 'PRON', '', None), ('das', 'der', 'PRON', '', None),
                 ('Buch', 'Buch', 'NOUN', '', None), END, ru='Он даёт мне эту книгу.')
        good['en'] = 'He gives me this book.'
        self.assertLess(examples.rank(good, 0, geben), examples.rank(odd, 0, geben))
        self.assertTrue(srcs.translates('добрый день', 'Всем добрый день!', 'ru', phrases=True))
        self.assertFalse(srcs.translates('добрый день', 'Всем добрый день!', 'ru'))

    def test_verb_at_the_start_is_not_the_noun(self):
        # «Bitte beruhige dich.» — Bitte привязано к die Bitte, а это глагол
        bitte = {'id': 'n:Bitte', 'lemma': 'Bitte', 'gender': ['f']}
        tok = ('Bitte', 'Bitte', 'NOUN', 'Number=Sing', 'n:Bitte')
        self.assertIsNone(examples.EXAMPLES['sg'][1](bitte, s(tok, ('beruhige', 'beruhigen', 'VERB', '', None), END), {'bitte'}))
        self.assertIsNotNone(examples.EXAMPLES['sg'][1](bitte, s(('Eine', 'ein', 'DET', '', None), tok, END), {'bitte'}))

    def test_separable_needs_the_particle(self):
        auf = {'id': 'v:aufstehen', 'lemma': 'aufstehen', 'sep': True, 'pres': [['stehe auf'], ['stehst auf'], ['steht auf'], ['stehen auf'], ['steht auf'], ['stehen auf']]}
        er = ('Er', 'er', 'PRON', '', None)
        p = ('auf', 'auf', 'ADP', '', None)
        found = examples.EXAMPLES['pres:3s'][1](auf, dict(s(er, fin('steht', 'stehen', '3s', 'v:aufstehen'), ('früh', 'früh', 'ADV', '', None), p, END), de='Er steht früh auf.'), set())
        self.assertEqual(found[:2], (1, 3))
        self.assertIsNone(examples.EXAMPLES['pres:3s'][1](auf, dict(s(er, fin('steht', 'stehen', '3s', 'v:aufstehen'), END), de='Er steht.'), set()))


if __name__ == '__main__':
    unittest.main()
