#!/usr/bin/env python3
"""Тесты правил глаголов: разбор форм источников, основная форма, Imperativ Sie, привязка во фразе.

  python3 -I tools/tests/test_verbs.py
"""
import copy, os, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
import morph, srcs, tatoeba as S, wordfiles  # noqa: E402
from checks import nouns, verbs, words  # noqa: E402
from verb_facts import verb_facts  # noqa: E402


def form(x, *tags, table=True):
    return {'form': x, 'tags': list(tags), **({'source': 'Flexion:x'} if table else {})}


IND = ('present', 'active', 'indicative')


class Dewikt(unittest.TestCase):
    def test_homonyms_share_table_head_rows_decide(self):
        # у überholen одна таблица на обе записи: «holt über» и «überholt»; запись — по своим строкам заголовка
        table = [form('ich hole über', 'first-person', 'singular', *IND), form('ich überhole', 'first-person', 'singular', *IND),
                 form('er/sie/es holt über', 'third-person', 'singular', *IND), form('er/sie/es überholt', 'third-person', 'singular', *IND)]
        insep = {'forms': [form('überhole', 'present', table=False), form('überholt', 'present', table=False)] + table}
        v = srcs.verb_forms(insep, 'dewikt')
        self.assertEqual(v['pres']['1s'], ['überhole'])
        self.assertEqual(v['pres']['3s'], ['überholt'])

    def test_reflexive_table_shifted_is_skipped(self):
        # у «sich freuen» wiktextract сдвигает столбец: читаем строки заголовка
        r = {'forms': [form('freue', 'present', table=False), form('freust', 'present', table=False),
                       form('freut', 'present', table=False), form('sich freuen', 'infinitive'),
                       form('Sg. 1. Pers.', 'present', 'indicative'), form('ich freue mich', 'present', 'subjunctive-i')]}
        v = srcs.verb_forms(r, 'dewikt')
        self.assertEqual([v['pres'][p] for p in ('1s', '2s', '3s')], [['freue'], ['freust'], ['freut']])
        self.assertTrue(v['refl'])

    def test_perfect_imperative_is_not_imperative(self):
        r = {'forms': [form('fahr!', 'imperative', 'second-person', 'singular', 'present', 'active'),
                       form('habe gefahren!', 'imperative', 'second-person', 'singular', 'perfect', 'active')]}
        self.assertEqual(srcs.verb_forms(r, 'dewikt')['imp']['du'], ['fahr'])


class Ruwikt(unittest.TestCase):
    def test_alternatives(self):
        self.assertEqual(srcs._alts('backst/bäckst'), ['backst', 'bäckst'])
        self.assertEqual(srcs._alts('back(e)'), ['back', 'backe'])
        self.assertEqual(srcs._alts('wisset, wisst'), ['wisset', 'wisst'])


class MainFirst(unittest.TestCase):
    def test_phrases_first(self):
        self.assertEqual(words.main_first(['fahr', 'fahre'], ['fahr', 'fahre'], [], {'fahre': 3}, lambda x: 2), ['fahre', 'fahr'])

    def test_votes_then_firsts(self):
        # lehn ab — только у dewikt, lehne ab — у трёх: основная lehne ab, хотя dewikt ставит её второй
        votes = {'lehn ab': 1, 'lehne ab': 3}.get
        self.assertEqual(words.main_first(['lehn ab', 'lehne ab'], ['lehn ab', 'lehne ab'], [[['lehne ab']]], {}, votes),
                         ['lehne ab', 'lehn ab'])

    def test_dewikt_order_breaks_tie(self):
        # fahren: dewikt sein, haben; enwikt haben, sein — порядок dewikt
        self.assertEqual(words.main_first(['sein', 'haben'], ['sein', 'haben'], [[['haben', 'sein']]], {}, lambda x: 2),
                         ['sein', 'haben'])

    def test_phrases_only_among_confirmed(self):
        # «er ist verhaftet» — Zustandspassiv: sein из одного источника фразы первым не ставят
        votes = {'haben': 2, 'sein': 1}.get
        self.assertEqual(words.main_first(['haben', 'sein'], ['haben', 'sein'], [[['haben']]], {'sein': 5}, votes),
                         ['haben', 'sein'])

    def test_single_phrase_does_not_count(self):
        self.assertEqual(words.main_first(['fahr', 'fahre'], ['fahr', 'fahre'], [], {'fahre': 1}, lambda x: 1), ['fahr', 'fahre'])


    def test_corpus_decides_main_form(self):
        # fragst 5723 — frägst 14 в корпусе: основная fragst, хоть фразы и голоса не различают
        corpus = {'fragst': 5723, 'frägst': 14}
        self.assertEqual(words.main_first(['frägst', 'fragst'], ['frägst', 'fragst'], [], {}, lambda x: 2, corpus, {'fragen'}),
                         ['fragst', 'frägst'])
        # слабый перевес (меньше чем в 5 раз) — решают фразы и голоса
        self.assertIsNone(words.corpus_first(['Balkons', 'Balkone'], {'Balkons': 30, 'Balkone': 10}, {'Balkon'}))
        # форма, равная лемме или форме другой клетки, в корпусе неотличима: Kilo, fischt у du и ihr
        self.assertIsNone(words.corpus_first(['Kilo', 'Kilos'], {'Kilo': 900, 'Kilos': 10}, {'Kilo'}))
        self.assertIsNone(words.corpus_first(['fischt', 'fischst'], {'fischt': 900, 'fischst': 10}, {'fischt', 'fische'}))
        # у омонима счёта в выписке нет (Schale — ещё и слово Schale): корпус молчит
        self.assertIsNone(words.corpus_first(['Schals', 'Schale'], {'Schals': 30}, {'Schal'}))


class Marks(unittest.TestCase):
    """Пометы форм (docs/data-model.md, «Пометы форм»): другое значение, региональная, устаревшая."""
    def test_dewikt_note_regional(self):
        r = {'word': 'fragen', 'notes': ['Die in der rechtsstehenden Tabelle an zweiter Stelle genannten Formen der '
                                         'Vokaländerung (frägst, frug, früge und so weiter) werden nur landschaftlich gebraucht.']}
        self.assertEqual(srcs.dewikt_marks(r, ['frage', 'fragst', 'frägst', 'fragt', 'frägt', 'fragte', 'frug'], False),
                         {'frägst': 'dewikt: региональная', 'frug': 'dewikt: региональная'})

    def test_dewikt_gender_regional(self):
        # род после региона или один в предложении о регионе — региональный; род у нормы — нет
        r = {'word': 'Butter', 'notes': ['Das Wort ist gemeindeutsch ein Femininum, in Österreich, der Schweiz und Teilen '
                                         'Süddeutschlands vor allem spontansprachlich und mundartlich auch ein Maskulinum. '
                                         'Im Mittelhessischen und im Alemannischen ist es regional mundartlich auch ein Neutrum.']}
        self.assertEqual(sorted(srcs.dewikt_gender_marks(r, ['f', 'm', 'n'])), ['m', 'n'])
        r = {'word': 'Kilo', 'notes': ['Das maskuline Genus ist in Österreich in der Umgangssprache in Verwendung.']}
        self.assertEqual(list(srcs.dewikt_gender_marks(r, ['m', 'n'])), ['m'])
        r = {'word': 'Thermometer', 'notes': ['Neben dem neutralen Genus (das Thermometer) ist bairisch, österreichisch, '
                                              'schwäbisch und schweizerisch auch der männliche Artikel (der Thermometer) gebräuchlich.']}
        self.assertEqual(list(srcs.dewikt_gender_marks(r, ['m', 'n'])), ['m'])
        r = {'word': 'Meter', 'notes': ['In Deutschland und der Schweiz hochsprachlich „der Meter“, fachsprachlich und regional '
                                        'auch „das Meter“.']}
        self.assertEqual(list(srcs.dewikt_gender_marks(r, ['m', 'n'])), ['n'])
        # без слова о регионе («selten») — оба рода; помечены все — не помечен ни один
        r = {'word': 'Link', 'notes': ['Neben dem männlichen Genus kommt auch selten das sächliche (Neutrum) vor.']}
        self.assertEqual(srcs.dewikt_gender_marks(r, ['m', 'n']), {})
        r = {'word': 'X', 'notes': ['In Österreich sind das maskuline und das neutrale Genus üblich.']}
        self.assertEqual(srcs.dewikt_gender_marks(r, ['m', 'n']), {})

    def test_dewikt_plural_of_another_sense(self):
        senses = [{'sense_index': '1'}, {'sense_index': '5', 'raw_tags': ['Plural 2']}]
        self.assertEqual(srcs.dewikt_marks({'word': 'Mann', 'senses': senses}, ['Männer', 'Mannen'], True),
                         {'Mannen': 'dewikt: Plural 2 — значение 5'})
        # «Plural 1» у первого значения и «Plural 2» у других — вторая форма чужая (Zins: Zinsen, Zinse)
        senses = [{'sense_index': '1', 'raw_tags': ['im Plural 1']}, {'sense_index': '2', 'raw_tags': ['Plural 2']}]
        self.assertEqual(list(srcs.dewikt_marks({'word': 'Zins', 'senses': senses}, ['Zinsen', 'Zinse'], True)), ['Zinse'])

    def test_dewikt_note_plural_k_and_suffix(self):
        r = {'word': 'Kinderwagen', 'notes': ['Der Plural 2 wird in Süddeutschland und Österreich verwendet.']}
        self.assertEqual(list(srcs.dewikt_marks(r, ['Kinderwagen', 'Kinderwägen'], True)), ['Kinderwägen'])
        r = {'word': 'Abschleppwagen', 'notes': ['Der Plural -wägen kommt in Süddeutschland und Österreich vor.']}
        self.assertEqual(list(srcs.dewikt_marks(r, ['Abschleppwagen', 'Abschleppwägen'], True)), ['Abschleppwägen'])
        r = {'word': 'Mädchen', 'notes': ['Der s-Plural ist veraltet oder umgangssprachlich.']}
        self.assertEqual(list(srcs.dewikt_marks(r, ['Mädchen', 'Mädchens'], True)), ['Mädchens'])

    def test_number_with_a_dot_does_not_end_the_sentence(self):
        r = {'word': 'Staat', 'notes': ['Die starke Form Stäte, die Form Staat und die bis ins 18. Jahrhundert gebräuchliche '
                                        'Form Staate sind veraltet und heute gänzlich ungebräuchlich.']}
        self.assertEqual(sorted(srcs.dewikt_marks(r, ['Staaten', 'Stäte', 'Staat', 'Staate'], True)), ['Staat', 'Staate', 'Stäte'])
        # лемма по имени без «Form» — это само слово: «benutzen wird … in Deutschland verwendet»
        r = {'word': 'benutzen', 'notes': ['In der Schriftsprache wird benutzen eher in Deutschland verwendet, während benützen '
                                           'in Österreich und der Schweiz mehr Verwendung findet.']}
        self.assertEqual(srcs.dewikt_marks(r, ['benutzen', 'benutzt'], False), {})

    def test_word_after_article_is_not_a_form(self):
        # «die Spachtel» — слово женского рода в ед. ч., не форма мн. ч. Spachtel
        r = {'word': 'Spachtel', 'notes': ['In Österreich wird ausschließlich das weibliche Genus die Spachtel verwendet.']}
        self.assertEqual(srcs.dewikt_marks(r, ['Spachtel', 'Spachteln'], True), {})

    def test_note_without_region_or_age(self):
        r = {'word': 'Schal', 'notes': ['Der Plural 2 wird seltener verwendet.']}
        self.assertEqual(srcs.dewikt_marks(r, ['Schals', 'Schale'], True), {})

    def test_enwikt_form_of(self):
        r = {'word': 'frägt', 'pos': 'verb', 'senses': [{'tags': ['colloquial', 'form-of', 'present', 'regional', 'singular', 'third-person'],
                                                         'form_of': [{'word': 'fragen'}]}]}
        self.assertEqual(srcs.enwikt_marks(r), [('fragen', '3s', 'frägt', 'enwikt: regional')])
        # archaic «du sollt» — только у du: ihr sollt остаётся; Schiffe archaic — дательный ед. ч., не множественное
        r = {'word': 'sollt', 'pos': 'verb', 'senses': [{'tags': ['archaic', 'form-of', 'present', 'second-person', 'singular'],
                                                         'form_of': [{'word': 'sollen'}]}]}
        self.assertEqual(srcs.enwikt_marks(r), [('sollen', '2s', 'sollt', 'enwikt: archaic')])
        r = {'word': 'Schiffe', 'pos': 'noun', 'senses': [{'tags': ['archaic', 'dative', 'form-of', 'plural', 'singular'],
                                                           'form_of': [{'word': 'Schiff'}]}]}
        self.assertEqual(srcs.enwikt_marks(r), [])
        r = {'word': 'Krägen', 'pos': 'noun', 'senses': [{'tags': ['form-of', 'plural'], 'form_of': [{'word': 'Kragen'}]}]}
        self.assertEqual(srcs.enwikt_marks(r), [])

    def test_marked_form_is_an_error_without_decided(self):
        ev = {'enwikt_marks': {'2s': {'frägst': 'enwikt: regional'}}}
        w = {'id': 'v:fragen', 'decided': {}}
        errs = []
        words.check_marked(w, ev, verbs, {'2s': ['fragst', 'frägst']}, lambda k, w, m: errs.append(k))
        self.assertEqual(errs, ['form-marked'])
        errs.clear()
        words.check_marked(dict(w, decided={'2s': 'так учит курс'}), ev, verbs, {'2s': ['fragst', 'frägst']}, lambda k, w, m: errs.append(k))
        self.assertEqual(errs, [])


class RealWords(unittest.TestCase):
    """Общая проверка слова (check_word, ею идёт verify) на настоящих записях: помета и форма двух источников."""
    @staticmethod
    def kinds(pos, lemma, change):
        spec = {'verbs': verbs, 'nouns': nouns}[pos]
        w = copy.deepcopy(next(x for x in wordfiles.load(pos) if x['id'] == f'{pos[0]}:{lemma}'))
        change(w)
        errs = []
        words.check_word(w, wordfiles.evidence(pos)[lemma], spec, lambda k, w, m: errs.append(k), lambda *a: None)
        return errs

    def test_marked_form_in_a_real_record(self):
        self.assertEqual(self.kinds('verbs', 'fragen', lambda w: None), [])
        self.assertIn('form-marked', self.kinds('verbs', 'fragen', lambda w: w['pres'][1].append('frägst')))
        self.assertIn('form-marked', self.kinds('nouns', 'Mann', lambda w: w['plural'].append('Mannen')))

    def test_form_of_two_sources_must_be_there(self):
        def drop(w):
            w['plural'].remove('Kaufleute')
            w['decided'] = {}
        self.assertIn('plural-missing', self.kinds('nouns', 'Kaufmann', drop))

    def test_two_sources_of_the_same_sense(self):
        e = {'gender': ['m'], 'plural': ['Kaufmänner'], 'gen_sg': ['Kaufmanns']}
        ev = {'enwikt': [{'gender': ['m'], 'plural': ['Kaufmänner', 'Kaufleute']}], 'ruwikt': [{'gender': ['m'], 'plural': ['Kaufleute']}]}
        self.assertEqual(nouns.two_sources(e, ev), ['Kaufmänner', 'Kaufleute'])
        # dewikt: только ед. ч. — формальные формы других не добавляются
        self.assertEqual(nouns.two_sources(dict(e, plural=[]), ev), [])


class Asked(unittest.TestCase):
    """Безличные: о каких лицах спрашиваем (verb_facts.asked)."""
    @staticmethod
    def phrase(person, number):
        return {'tok': [['x', 'stimmen', 'VERB', f'Mood=Ind|Number={number}|Person={person}|Tense=Pres|VerbForm=Fin', 'v:stimmen']]}

    def asked(self, third, stray):
        w = {'pres': [['stimme'], ['stimmst'], ['stimmt'], ['stimmen'], ['stimmt'], ['stimmen']]}
        ss = [self.phrase('3', 'Sing')] * third + [self.phrase('2', 'Plur')] * stray
        return verb_facts(ss, {'v:stimmen': w})['v:stimmen']['asked']

    def test_two_stray_phrases_do_not_make_all_persons(self):
        # stimmen: 39 фраз «das stimmt», две — «Für wen stimmt ihr?» (голосовать)
        self.assertEqual(self.asked(39, 2), ['3s'])

    def test_real_use_with_other_persons_keeps_all(self):
        self.assertIsNone(self.asked(39, 3))
        self.assertIsNone(self.asked(20, 2))


class Sie(unittest.TestCase):
    def test_sie(self):
        self.assertEqual(verbs.sie('fahren'), 'fahren Sie')
        self.assertEqual(verbs.sie('stehen auf'), 'stehen Sie auf')


def verb(lemma, pres, pp=(), level: str | None = 'A1', id_=None):
    return {'id': id_ or f'v:{lemma}', 'lemma': lemma, 'pres': [[x] for x in pres], 'past': [[]] * 6, 'pp': list(pp),
            'imp': [[], [], []], 'level': level, 'ru': None, 'en': None}


GEFALLEN = verb('gefallen', ['gefalle', 'gefällst', 'gefällt', 'gefallen', 'gefallt', 'gefallen'], ['gefallen'])
FAELLEN = verb('fällen', ['fälle', 'fällst', 'fällt', 'fällen', 'fällt', 'fällen'], ['gefällt'])
KOENNEN = verb('können', ['kann', 'kannst', 'kann', 'können', 'könnt', 'können'], ['können'])
KOENNEN2 = verb('können', ['kann', 'kannst', 'kann', 'können', 'könnt', 'können'], ['gekonnt'], None, 'v:können:2')
INDEX = S.verb_index({('gefallen', 'v'): [GEFALLEN], ('fällen', 'v'): [FAELLEN], ('können', 'v'): [KOENNEN, KOENNEN2]})
PRES3 = 'Mood=Ind|Number=Sing|Person=3|Tense=Pres|VerbForm=Fin'


class Link(unittest.TestCase):
    def test_cell_decides(self):
        # gefällt: в Präsens — gefallen, Partizip II — fällen (лемма spaCy «gefällen» не помогает)
        self.assertEqual(S.verb_candidates('gefällt', 'gefällen', INDEX, PRES3), [GEFALLEN])
        self.assertEqual(S.verb_candidates('gefällt', 'gefällen', INDEX, 'VerbForm=Part'), [FAELLEN])

    def test_same_form_goes_to_course(self):
        # können «мочь» и «уметь»: форма kann у обоих — запись курса
        self.assertEqual(S.link_any('v', 'kann', 'können', 'kann', PRES3, {}, {}, INDEX, {}), 'v:können')

    def test_different_form_stays_unknown(self):
        cands = [KOENNEN, KOENNEN2]
        self.assertIsNone(S.same_form(cands, 'gekonnt', 'VerbForm=Part'))

    def test_surface_slot_by_neighbour_pronoun(self):
        idx = S.verb_index({('kaufen', 'v'): [verb('kaufen', ['kaufe', 'kaufst', 'kauft', 'kaufen', 'kauft', 'kaufen'])]})
        # «ihr» не рядом с глаголом — чаще «ей»: kauft — и er, и ihr, лицо не решено
        self.assertIsNone(S.surface_verbs(['Maria', 'kauft', 'heute', 'ihr', 'Blumen'], idx)['v:kaufen'][1])
        self.assertEqual(S.surface_verbs(['Kauft', 'ihr', 'Brot'], idx)['v:kaufen'][1], '2p')

    def test_separable_particle_at_end(self):
        idx = S.verb_index({('aufstehen', 'v'): [verb('aufstehen', ['stehe auf', 'stehst auf', 'steht auf', 'stehen auf',
                                                                     'steht auf', 'stehen auf'])]})
        self.assertEqual(S.surface_verbs(['Ich', 'stehe', 'um', 'sieben', 'auf'], idx)['v:aufstehen'][1], '1s')
        self.assertNotIn('v:aufstehen', S.surface_verbs(['Das', 'Buch', 'steht', 'auf', 'dem', 'Tisch'], idx))



class Particle(unittest.TestCase):
    def test_particle_of_one_and_two_words(self):
        import morph
        auf = {'sep': True, 'pres': [[], [], ['steht auf']]}
        gut = {'sep': True, 'pres': [[], [], ['macht wieder gut']]}
        self.assertEqual(morph.particle(auf, 'stehe'), 'auf')
        self.assertIsNone(morph.particle(auf, 'aufstehen'))
        self.assertEqual(morph.particle(gut, 'macht'), 'wieder gut')
        self.assertIsNone(morph.particle(gut, 'wiedergutmachen'))


class Reflexive(unittest.TestCase):
    """Возвратное местоимение во фразе — признак возвратного глагола в tools/build.py."""
    @staticmethod
    def t(text, upos='PRON', m=''):
        return [text, text.lower(), upos, m, None]

    def test_pronoun_of_the_subject(self):
        habe = self.t('habe', 'AUX', 'Mood=Ind|Number=Sing|Person=1|Tense=Pres|VerbForm=Fin')
        self.assertTrue(morph.reflexive([self.t('Ich'), habe, self.t('mich'), self.t('verspätet', 'VERB', 'VerbForm=Part')]))
        beeil = self.t('Beeil', 'VERB', 'Mood=Imp|Number=Sing|Person=2|VerbForm=Fin')
        self.assertTrue(morph.reflexive([beeil, self.t('dich')]))
        self.assertTrue(morph.reflexive([self.t('Er'), self.t('freut', 'VERB'), self.t('sich')]))

    def test_object_of_another_person_is_not_reflexive(self):
        sieht = self.t('sieht', 'VERB', 'Mood=Ind|Number=Sing|Person=3|Tense=Pres|VerbForm=Fin')
        self.assertFalse(morph.reflexive([self.t('Er'), sieht, self.t('mich')]))


class Translations(unittest.TestCase):
    def test_labels_and_bracket_fragments(self):
        self.assertEqual(srcs.strip_labels('разг. папа'), 'папа')
        self.assertEqual(srcs.strip_labels('мн. ч. сооружение, устройство'), 'сооружение, устройство')
        self.assertEqual(srcs.strip_labels('снимать (деньги)'), 'снимать (деньги)')
        self.assertEqual(srcs.ru_items('sich ~  подружиться', labels=True), ['подружиться'])
        self.assertEqual(srcs.ru_items('bark ( at someone') + srcs.ru_items('something )'), ['bark'])


class Distinct(unittest.TestCase):
    def test_same_first_translation_same_level(self):
        ws = [{'id': 'v:müssen', 'level': 'A1', 'ru': 'быть должным', 'decided': {}},
              {'id': 'v:sollen', 'level': 'A1', 'ru': 'быть должным, следует', 'decided': {}},
              {'id': 'v:tun', 'level': 'A1', 'ru': 'делать (вообще), совершать', 'decided': {}},
              {'id': 'v:machen', 'level': 'A1', 'ru': 'делать', 'decided': {}},
              {'id': 'v:schulden', 'level': 'A2', 'ru': 'быть должным', 'decided': {}}]
        errs, warns = [], []
        words.check_distinct('verbs', ws, lambda k, w, m: errs.append(w['id']), lambda k, w, m: warns.append(w['id']))
        self.assertEqual(sorted(errs), ['v:müssen', 'v:sollen'])  # скобки различают tun и machen; A2 — другой уровень
        ws[1]['decided']['ru_same'] = 'причина'
        errs = []
        words.check_distinct('verbs', ws, lambda k, w, m: errs.append(w['id']), lambda k, w, m: None)
        self.assertEqual(errs, [])
        words.check_distinct('nouns', ws[:2], lambda k, w, m: errs.append(w['id']), lambda k, w, m: warns.append(w['id']))
        self.assertEqual(errs, [])


class Merge(unittest.TestCase):
    def test_existing_kept_new_added(self):
        import lexicon
        have = [{'id': 'v:fahren', 'lemma': 'fahren', 'ru': 'ехать', 'decided': {'ru': 'решение'}}]
        built = [{'id': 'v:fahren', 'lemma': 'fahren', 'ru': 'водить', 'decided': {}},
                 {'id': 'v:möchten', 'lemma': 'möchten', 'ru': 'хотеть', 'decided': {}}]
        out, new = lexicon.merge(built, have)
        self.assertEqual(out, [have[0], built[1]])
        self.assertEqual(new, [built[1]])


def cls(lemma, pres, past, pp):
    return sorted(verbs.verb_class(lemma, pres.split(', '), [past], [pp]))


class Classes(unittest.TestCase):
    """Класс глагола по формам — термины docs/data-model.md, «Глагол: классы»; тот же разбор будет в core на шаге 15."""
    def test_weak(self):
        self.assertEqual(cls('machen', 'mache, machst, macht, machen, macht, machen', 'machte', 'gemacht'), ['weak'])
        self.assertEqual(cls('arbeiten', 'arbeite, arbeitest, arbeitet, arbeiten, arbeitet, arbeiten', 'arbeitete', 'gearbeitet'), ['weak'])
        self.assertEqual(cls('einkaufen', 'kaufe ein, kaufst ein, kauft ein, kaufen ein, kauft ein, kaufen ein', 'kaufte ein', 'eingekauft'), ['weak'])
        self.assertEqual(cls('wiedergutmachen', 'mache wieder gut, machst wieder gut, macht wieder gut, machen wieder gut, '
                             'macht wieder gut, machen wieder gut', 'machte wieder gut', 'wiedergutgemacht'), ['weak'])
        self.assertEqual(cls('wandern', 'wandere, wanderst, wandert, wandern, wandert, wandern', 'wanderte', 'gewandert'), ['weak'])

    def test_strong(self):
        self.assertEqual(cls('fahren', 'fahre, fährst, fährt, fahren, fahrt, fahren', 'fuhr', 'gefahren'), ['strong', 'vowel'])
        self.assertEqual(cls('stehen', 'stehe, stehst, steht, stehen, steht, stehen', 'stand', 'gestanden'), ['strong'])
        self.assertEqual(cls('aufstehen', 'stehe auf, stehst auf, steht auf, stehen auf, steht auf, stehen auf', 'stand auf', 'aufgestanden'), ['strong'])
        self.assertEqual(cls('schreien', 'schreie, schreist, schreit, schreien, schreit, schreien', 'schrie', 'geschrien'), ['strong'])
        # nimmst, läuft, stößt: смена гласной в Präsens — признак, а не класс
        self.assertEqual(cls('nehmen', 'nehme, nimmst, nimmt, nehmen, nehmt, nehmen', 'nahm', 'genommen'), ['strong', 'vowel'])
        self.assertEqual(cls('laufen', 'laufe, läufst, läuft, laufen, lauft, laufen', 'lief', 'gelaufen'), ['strong', 'vowel'])
        self.assertEqual(cls('stoßen', 'stoße, stößt, stößt, stoßen, stoßt, stoßen', 'stieß', 'gestoßen'), ['strong', 'vowel'])

    def test_mixed(self):
        self.assertEqual(cls('bringen', 'bringe, bringst, bringt, bringen, bringt, bringen', 'brachte', 'gebracht'), ['mixed'])
        self.assertEqual(cls('kennen', 'kenne, kennst, kennt, kennen, kennt, kennen', 'kannte', 'gekannt'), ['mixed'])
        self.assertEqual(cls('denken', 'denke, denkst, denkt, denken, denkt, denken', 'dachte', 'gedacht'), ['mixed'])

    def test_irregular(self):
        self.assertEqual(cls('sein', 'bin, bist, ist, sind, seid, sind', 'war', 'gewesen'), ['irregular'])
        self.assertEqual(cls('haben', 'habe, hast, hat, haben, habt, haben', 'hatte', 'gehabt'), ['irregular'])
        self.assertEqual(cls('werden', 'werde, wirst, wird, werden, werdet, werden', 'wurde', 'geworden'), ['irregular', 'vowel'])
        self.assertEqual(cls('tun', 'tue, tust, tut, tun, tut, tun', 'tat', 'getan'), ['irregular'])
        # Präteritopräsentien: ich и er одной формой
        self.assertEqual(cls('können', 'kann, kannst, kann, können, könnt, können', 'konnte', 'gekonnt'), ['irregular'])
        self.assertEqual(cls('sollen', 'soll, sollst, soll, sollen, sollt, sollen', 'sollte', 'gesollt'), ['irregular'])
        self.assertEqual(cls('wissen', 'weiß, weißt, weiß, wissen, wisst, wissen', 'wusste', 'gewusst'), ['irregular'])

# выписка schaffen, как у источников: таблица перевода dewikt и глоссы enwikt — у каждой записи со своими формами
SCHAFFEN = {'dewikt': [{'past3s': ['schuf'], 'ru': {'1': ['создать / создавать']}, 'en': {'1': ['create', 'shape']}},
                       {'past3s': ['schaffte'], 'ru': {'1': ['справляться / справиться']}, 'en': {'1': ['make', 'manage']}}],
            'enwikt': [{'past3s': ['schuf'], 'en': ['to create, make, form, shape']},
                       {'past3s': ['schaffte'], 'en': ['to get done, to accomplish', 'to manage, to make it']}],
            'ruwikt': [{'past3s': [], 'ru': ['создавать', 'справиться']}], 'freedict': ['справиться', 'создать']}


def pair_errors(w):
    out = []
    verbs.sense_pair({'level': 'A1', 'decided': {}, **w}, SCHAFFEN, lambda k, w, m: out.append(k))
    return out


def er(xs):
    """Präteritum записи по лицам: известна только форма er."""
    return [[], [], xs, [], [], []]


class Homonyms(unittest.TestCase):
    """Омоним с другим Präteritum: перевод — из записей источников с теми же формами (docs/data-model.md,
    «Глагол: омонимы»); ruwikt без форм и FreeDict значение не выбирают."""
    def test_pair_from_one_entry(self):
        self.assertEqual(pair_errors({'past': er(['schaffte']), 'ru': 'справиться', 'en': 'manage'}), [])
        self.assertEqual(pair_errors({'past': er(['schuf']), 'ru': 'создавать', 'en': 'create, shape'}), [])

    def test_forms_of_one_meaning_of_other(self):
        # schuf с «справиться»: перевод знают FreeDict и ruwikt без форм, но не записи с формами schuf
        self.assertEqual(pair_errors({'past': er(['schuf']), 'ru': 'справиться', 'en': 'shape, make'}), ['ru-sense'])
        self.assertEqual(pair_errors({'past': er(['schaffte']), 'ru': 'справиться', 'en': 'create'}), ['en-sense'])

    def test_decided_and_no_homonym_pass(self):
        self.assertEqual(pair_errors({'past': er(['schuf']), 'ru': 'справиться', 'en': 'make',
                                      'decided': {'ru': 'причина'}}), [])
        one = {**SCHAFFEN, 'dewikt': SCHAFFEN['dewikt'][:1]}
        self.assertFalse(verbs.homonym(one))
        self.assertTrue(verbs.homonym(SCHAFFEN))

    def test_import_matches_by_forms(self):
        from parts import verbs as parts_verbs
        e = SCHAFFEN['dewikt'][0]
        self.assertEqual(parts_verbs.POS.match(e, SCHAFFEN['enwikt'], SCHAFFEN), SCHAFFEN['enwikt'][:1])
        self.assertEqual(parts_verbs.POS.match(e, SCHAFFEN['ruwikt'], SCHAFFEN), [])
        self.assertFalse(parts_verbs.POS.freedict_votes(SCHAFFEN))

    def test_cases_from_review(self):
        # пары до исправления, выписки — настоящие (evidence/verbs.jsonl): у каждой перевод от другого омонима
        ev = wordfiles.evidence('verbs')
        old = {'schaffen': (['schuf'], ['haben'], 'справиться', 'shape, make'),
               'weichen': (['wich'], ['sein'], 'мокнуть, вымачиваться', 'give way'),
               'unterziehen': (['unterzog'], ['haben'], 'подтягивать, подтаскивать', 'undergo'),
               'unterlaufen': (['unterlief'], ['sein'], 'бежать подо что-л., укрыться под чем-л.', 'to circumvent'),
               'überziehen': (['zog über'], ['haben'], 'покрывать', 'put on'),
               'hängen': (['hängte'], ['haben'], 'висеть, вешать', 'hang'),
               'hinziehen': (['zog hin'], ['sein'], 'тащить, тянуть', 'move in')}
        for lemma, (past, aux, ru, en) in old.items():
            out = []
            verbs.sense_pair({'level': 'A1', 'decided': {}, 'past': er(past), 'aux': aux, 'ru': ru, 'en': en},
                             ev[lemma], lambda k, w, m, out=out: out.append(k))
            self.assertIn('ru-sense', out, lemma)
        # schleifen проверка не видит: у dewikt «точить» стоит в записи schleifte рядом с en drag — ошибка его
        # таблицы перевода; исправлено решением (decided), см. docs/data-model.md, «Глагол: омонимы»
        out = []
        verbs.sense_pair({'level': 'B1', 'decided': {}, 'past': er(['schleifte']), 'aux': ['haben'], 'ru': 'точить',
                          'en': 'drag'}, ev['schleifen'], lambda k, w, m: out.append(k))
        self.assertEqual(out, [])


if __name__ == '__main__':
    unittest.main()
