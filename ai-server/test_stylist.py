import json
import unittest
from unittest import mock

import stylist


def item(id, section, category, warmth=None):
    return {'id': id, 'section': section, 'category': category, 'name': id, 'profile': {'warmth': warmth} if warmth else None}


WARDROBE = [item('tee', 'Верх', 'Футболка', 2), item('sweater', 'Верх', 'Свитер', 4), item('dress', 'Верх', 'Платье', 2),
            item('jeans', 'Низ', 'Джинсы'), item('skirt', 'Низ', 'Юбка'), item('shorts', 'Низ', 'Шорты', 1),
            item('tights', 'Низ', 'Колготки'), item('sneakers', 'Обувь', 'Кроссовки'), item('heels', 'Обувь', 'Туфли'),
            item('leather', 'Верхняя одежда', 'Куртка', 3), item('puffer', 'Верхняя одежда', 'Пуховик', 5),
            item('bag', 'Сумки', 'Сумка'), item('clutch', 'Сумки', 'Клатч')]


class CheckTest(unittest.TestCase):
    def test_whole_outfits_only(self):
        self.assertEqual(stylist.check(['tee', 'jeans', 'sneakers'], WARDROBE), ['tee', 'jeans', 'sneakers'])
        self.assertIsNone(stylist.check(['tee', 'sneakers'], WARDROBE))
        self.assertIsNone(stylist.check(['tee', 'jeans'], WARDROBE))  # shoes exist in the wardrobe
        self.assertIsNone(stylist.check(['dress', 'jeans', 'heels'], WARDROBE))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'skirt', 'sneakers'], WARDROBE))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'sneakers', 'bag', 'clutch'], WARDROBE))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'tights', 'sneakers'], WARDROBE))
        self.assertEqual(stylist.check(['dress', 'tights', 'heels', 'ghost'], WARDROBE), ['dress', 'tights', 'heels'])

    def test_weather(self):
        self.assertIsNone(stylist.check(['tee', 'shorts', 'sneakers', 'puffer'], WARDROBE, 5))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'sneakers'], WARDROBE, 5))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'sneakers', 'leather'], WARDROBE, -5))
        self.assertTrue(stylist.check(['tee', 'jeans', 'sneakers', 'puffer'], WARDROBE, -5))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'sneakers', 'puffer'], WARDROBE, 25))
        self.assertIsNone(stylist.check(['sweater', 'jeans', 'sneakers'], WARDROBE, 24))
        self.assertTrue(stylist.check(['tee', 'jeans', 'sneakers', 'leather'], WARDROBE, 17, 'rain'))


class WeatherAndOccasionTest(unittest.TestCase):
    """The stylist obeys the weather and the occasion as the app judges them (2026-12-22: a satin dress in the snow, a hoodie at an interview)."""

    def test_no_bare_legs_in_the_cold(self):
        self.assertIsNone(stylist.check(['dress', 'heels', 'puffer'], WARDROBE, -3))
        self.assertIsNone(stylist.check(['tee', 'skirt', 'heels', 'leather'], WARDROBE, 3))
        self.assertTrue(stylist.check(['dress', 'tights', 'heels', 'puffer'], WARDROBE, -3), 'tights cover the legs')
        self.assertTrue(stylist.check(['tee', 'skirt', 'heels', 'leather'], WARDROBE, 8), 'an ordinary skirt still does at 8°C')
        self.assertIsNone(stylist.check(['tee', 'shorts', 'heels'], WARDROBE, 14), 'shorts are summery: not below 12°C')
        self.assertEqual(stylist.cold_legs([item('maxi', 'Низ', 'Макси-юбка')], 2), [], 'a long skirt keeps the legs warmer')

    def test_boots_in_the_snow_when_there_are_boots(self):
        wardrobe = WARDROBE + [item('boots', 'Обувь', 'Ботинки'), item('sandals', 'Обувь', 'Сандалии')]
        self.assertIsNone(stylist.check(['sweater', 'jeans', 'sneakers', 'puffer'], wardrobe, -2, 'snow'))
        self.assertTrue(stylist.check(['sweater', 'jeans', 'boots', 'puffer'], wardrobe, -2, 'snow'))
        self.assertTrue(stylist.check(['sweater', 'jeans', 'sneakers', 'puffer'], WARDROBE, -2, 'snow'), 'no boots to choose: trainers do')
        self.assertIsNone(stylist.check(['sweater', 'jeans', 'sandals', 'puffer'], wardrobe + [], -2))

    def test_the_occasion_rules_out_what_the_app_rules_out(self):
        wardrobe = WARDROBE + [item('hoodie', 'Верх', 'Худи'), item('trousers', 'Низ', 'Брюки'), item('loafers', 'Обувь', 'Лоферы')]
        self.assertIsNone(stylist.check(['hoodie', 'trousers', 'loafers'], wardrobe, 18, event='Собеседование'))
        self.assertTrue(stylist.check(['hoodie', 'trousers', 'loafers'], wardrobe, 18, event='Прогулка'))
        self.assertIsNone(stylist.check(['tee', 'jeans', 'sneakers'], wardrobe, 18, event='Театр'))
        sporty = [dict(entry, profile={'formality': 1}) if entry['id'] == 'tee' else entry for entry in wardrobe]
        self.assertIsNone(stylist.check(['tee', 'trousers', 'loafers'], sporty, 18, event='Совещание'))
        self.assertTrue(stylist.check(['tee', 'trousers', 'loafers'], sporty, 18, event='Работа'))

    def test_compose_passes_the_occasion_to_the_check(self):
        answer = json.dumps({'looks': [
            {'ids': ['tee', 'jeans', 'sneakers'], 'title': 'Tee and jeans'},
            {'ids': ['dress', 'tights', 'heels'], 'title': 'Dress'}]})
        with mock.patch.object(stylist, '_call', return_value=answer), mock.patch.object(stylist.style_space, 'harmony', return_value=None):
            looks = stylist.compose(WARDROBE, {'temperature': 18, 'event': 'Театр'}, 4)
        self.assertEqual([look['itemIds'] for look in looks], [['dress', 'tights', 'heels']])

    def test_a_dress_of_the_old_section_is_offered(self):
        wardrobe = [dict(entry, section='Платья') if entry['id'] == 'dress' else entry for entry in WARDROBE]
        answer = json.dumps({'looks': [{'ids': ['dress', 'heels', 'bag'], 'title': 'Dress'}]})
        with mock.patch.object(stylist, '_call', return_value=answer), mock.patch.object(stylist.style_space, 'harmony', return_value=None):
            looks = stylist.compose(wardrobe, {'temperature': 22, 'event': 'Свидание'}, 4)
        self.assertEqual([look['itemIds'] for look in looks], [['dress', 'heels', 'bag']])

    def test_the_prompt_names_the_weather_rules(self):
        self.assertIn('Legs freeze first', stylist.COMPOSE_PROMPT)
        self.assertIn('closed warm shoes', stylist.COMPOSE_PROMPT)


LAYERS = WARDROBE + [item('tee2', 'Верх', 'Футболка'), item('longsleeve', 'Верх', 'Лонгслив'), item('shirt', 'Верх', 'Рубашка'),
                     item('cardigan', 'Верх', 'Кардиган'), item('trench', 'Верхняя одежда', 'Тренч', 3)]


class SameKindTest(unittest.TestCase):
    def test_never_two_tops_worn_the_same_way(self):
        self.assertIsNone(stylist.check(['tee', 'tee2', 'jeans', 'sneakers'], LAYERS))
        self.assertIsNone(stylist.check(['tee', 'longsleeve', 'jeans', 'sneakers'], LAYERS))
        self.assertIsNone(stylist.check(['tee', 'shirt', 'jeans', 'sneakers'], LAYERS))  # a shirt never over a T-shirt
        self.assertEqual(stylist.check(['tee', 'sweater', 'jeans', 'sneakers'], LAYERS), ['tee', 'sweater', 'jeans', 'sneakers'])
        self.assertEqual(stylist.check(['shirt', 'cardigan', 'jeans', 'sneakers'], LAYERS), ['shirt', 'cardigan', 'jeans', 'sneakers'])

    def test_around_a_tee_no_second_tee(self):
        for other in ('tee2', 'longsleeve', 'shirt'):
            self.assertIsNone(stylist.check(['tee', other, 'jeans', 'sneakers'], LAYERS, anchor_id='tee'), other)
        # Worn over it: a sweater, a cardigan, a jacket.
        self.assertTrue(stylist.check(['tee', 'sweater', 'jeans', 'sneakers'], LAYERS, anchor_id='tee'))
        self.assertTrue(stylist.check(['tee', 'cardigan', 'jeans', 'sneakers', 'leather'], LAYERS, anchor_id='tee'))
        self.assertIsNone(stylist.check(['shirt', 'jeans', 'sneakers'], LAYERS, anchor_id='tee'), 'the anchor must be in it')

    def test_around_a_coat_or_bottom_no_second_of_its_kind(self):
        self.assertIsNone(stylist.check(['tee', 'jeans', 'sneakers', 'leather', 'trench'], LAYERS, anchor_id='trench'))
        self.assertTrue(stylist.check(['tee', 'jeans', 'sneakers', 'trench'], LAYERS, anchor_id='trench'))
        self.assertTrue(stylist.check(['dress', 'tights', 'heels'], LAYERS, anchor_id='dress'))

    def test_compose_drops_a_second_tee_around_the_tee(self):
        answer = json.dumps({'looks': [
            {'ids': ['tee', 'tee2', 'jeans', 'sneakers'], 'title': 'Two tees'},
            {'ids': ['tee', 'longsleeve', 'jeans', 'sneakers'], 'title': 'Tee and longsleeve'},
            {'ids': ['tee', 'jeans', 'sneakers', 'leather'], 'title': 'Tee and jacket'},
            {'ids': ['tee', 'sweater', 'skirt', 'heels'], 'title': 'Tee under a sweater'}]})
        with mock.patch.object(stylist, '_call', return_value=answer) as call:
            looks = stylist.compose(LAYERS, {'anchorId': 'tee', 'temperature': 16, 'event': 'Работа'}, 4)
        self.assertEqual(sorted(look['title'] for look in looks), ['Tee and jacket', 'Tee under a sweater'])
        prompt = call.call_args[0][1]['prompt']
        self.assertIn('no second Футболка', prompt)
        self.assertIn('working day at the office', prompt)


class ComposeTest(unittest.TestCase):
    def test_keeps_valid_unique_looks(self):
        answer = json.dumps({'looks': [
            {'ids': ['tee', 'jeans', 'sneakers'], 'title': 'A', 'why': 'w', 'tips': ['t']},
            {'ids': ['tee', 'jeans', 'heels'], 'title': 'Same core'},
            {'ids': ['tee', 'skirt'], 'title': 'No shoes'},
            {'ids': ['dress', 'heels', 'clutch'], 'title': 'B'}]})
        with mock.patch.object(stylist, '_call', return_value='```json\n' + answer + '\n```'):
            looks = stylist.compose(WARDROBE, {'temperature': 18}, 4)
        self.assertEqual([look['title'] for look in looks], ['A', 'B'])

    def test_cut_off_answer_keeps_whole_looks(self):
        text = '{"looks": [{"ids": ["tee", "jeans", "sneakers"], "title": "A", "why": "w", "tips": ["t"]}, {"ids": ["dress", "he'
        self.assertEqual([look['title'] for look in stylist._looks(text)], ['A'])

    def test_anchor_required(self):
        answer = json.dumps({'looks': [{'ids': ['tee', 'jeans', 'sneakers']}, {'ids': ['dress', 'heels']}]})
        with mock.patch.object(stylist, '_call', return_value=answer):
            looks = stylist.compose(WARDROBE, {'anchorId': 'dress'}, 4)
        self.assertEqual([look['itemIds'] for look in looks], [['dress', 'heels']])


if __name__ == '__main__':
    unittest.main()


class RankTest(unittest.TestCase):
    def test_pieces_that_go_together_rise(self):
        import base64
        import numpy as np
        import style_space
        dims = style_space._load()[0].shape[1]
        rng = np.random.default_rng(0)
        code = lambda v: base64.b64encode(np.clip(np.round(v / np.linalg.norm(v) * 127), -127, 127).astype(np.int8).tobytes()).decode()
        base = rng.standard_normal(dims)
        close = {name: code(base + .2 * rng.standard_normal(dims)) for name in ('tee', 'jeans', 'sneakers')}
        far = {name: code(rng.standard_normal(dims)) for name in ('dress', 'heels')}
        by_id = {item['id']: {**item, 'styleVec': close.get(item['id']) or far.get(item['id'])} for item in WARDROBE}
        looks = [{'itemIds': ['dress', 'heels']}, {'itemIds': ['tee', 'jeans', 'sneakers']}]
        self.assertEqual(stylist.rank(looks, by_id)[0]['itemIds'], ['tee', 'jeans', 'sneakers'])
        self.assertGreater(style_space.harmony(list(close.values())), .8)
        # Without vectors the stylist's own order stands.
        self.assertEqual(stylist.rank(looks, {item['id']: item for item in WARDROBE}), looks)


class FeedbackTest(unittest.TestCase):
    def setUp(self):
        import os, tempfile
        import feedback
        self.feedback = feedback
        self.dir = tempfile.TemporaryDirectory()
        os.environ['AI_FEEDBACK_DB'] = os.path.join(self.dir.name, 'f.sqlite3')
        feedback.reset_state_for_tests()

    def tearDown(self):
        self.feedback.reset_state_for_tests()
        self.dir.cleanup()

    def test_a_saved_category_is_kept_with_the_embedding_and_goes_with_the_account(self):
        import numpy as np
        f = self.feedback
        f.remember_analysis('abc123abc123', np.ones(768) / np.sqrt(768), 'Свитер', True)
        self.assertFalse(f.category_chosen('anna', 'unknown00000', 'Кардиган'))
        self.assertTrue(f.category_chosen('anna', 'abc123abc123', 'Кардиган'))
        self.assertTrue(f.category_chosen('anna', 'abc123abc123', 'Кардиган'))  # saved twice: one example
        f.look_action('anna', 'tryon', {'pieces': []})
        db = f._database()
        row = db.execute('SELECT proposed, chosen, unsure, length(embedding) FROM category_feedback').fetchall()
        self.assertEqual(row, [('Свитер', 'Кардиган', 1, 768 * 2)])
        self.assertNotIn('anna', db.execute('SELECT owner FROM look_feedback').fetchone()[0])
        f.purge_owner('anna')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM category_feedback').fetchone()[0], 0)
        self.assertEqual(db.execute('SELECT COUNT(*) FROM look_feedback').fetchone()[0], 0)
