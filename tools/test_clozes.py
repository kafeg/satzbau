#!/usr/bin/env python3
"""Тесты фразы для пропуска рода и множественного (tools/clozes.py).

  python3 -I tools/test_clozes.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clozes  # noqa: E402

LAMPE = {'id': 'n:Lampe', 'lemma': 'Lampe', 'gender': ['f']}
TISCH = {'id': 'n:Tisch', 'lemma': 'Tisch', 'gender': ['m']}


def s(*tok, ru='Лампа погасла.', ru_by='tatoeba:1'):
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
        self.assertIs(clozes.GAPS['plural'], clozes.plural_gap)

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

    def test_no_plural_no_gap(self):
        obst = {'id': 'n:Obst', 'lemma': 'Obst', 'gender': ['n'], 'plural': []}
        self.assertIsNone(clozes.plural_gap(obst, s(ICH, HABE, ('Obst', 'Obst', 'NOUN', 'Number=Sing', 'n:Obst'), END)))


if __name__ == '__main__':
    unittest.main()
