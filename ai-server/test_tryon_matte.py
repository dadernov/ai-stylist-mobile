import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

import face_guard
import tryon_matte
import tryon_policy
from test_footwear_guard import labels


class Matte(unittest.TestCase):
    def setUp(self):
        self.face = face_guard.Face((85, 25, 30, 40), np.array([[92, 37], [108, 37], [100, 45], [94, 54], [106, 54]], float))

    def test_shoe_selection_does_not_restore_original_shoes(self):
        image = Image.new('RGB', (200, 400), (100, 100, 100))
        _, keep, _ = tryon_matte.prepare(image, image, labels(), labels(), [self.face], ['shoes'])
        keep = np.asarray(keep)
        self.assertTrue((keep[np.isin(labels(), [9, 10])] == 0).all())
        self.assertTrue((keep[labels() == 4] == 0).all())
        self.assertTrue((keep[labels() == 11] == 255).all())

    def test_long_hem_may_cover_source_shoes(self):
        source, generated = labels(), labels()
        generated[180:, 60:150] = 4
        image = Image.new('RGB', (200, 400), (100, 100, 100))
        _, keep, _ = tryon_matte.prepare(image, image, source, generated, [self.face], ['long_outer'])
        self.assertEqual(keep.getpixel((80, 375)), 0)

    def test_other_person_at_photo_edge_is_unchanged(self):
        source, generated = labels(), labels()
        source[150:220, :15] = 4
        image = Image.new('RGB', (200, 400), (100, 100, 100))
        before = source.copy()
        _, keep, _ = tryon_matte.prepare(image, image, source, generated, [self.face], ['top', 'bottom'])
        self.assertTrue((np.asarray(keep)[150:220, :15] == 255).all())
        np.testing.assert_array_equal(source, before)

    def test_unknown_slots_fail_without_guessing_a_mask(self):
        with self.assertRaises(ValueError):
            tryon_matte.prepare(None, None, None, None, [], ['umbrella'])

    def test_old_white_cuff_is_not_reinserted_around_generated_hand(self):
        source_labels = labels()
        source_labels[200:225, 140:153] = 15
        generated_labels = source_labels.copy()
        generated_labels[190:205, 140:153] = 4
        generated_labels[205:230, 140:153] = 15
        source = Image.new('RGB', (200, 400), (120, 130, 140))
        source.paste((245, 245, 245), (140, 190, 153, 200))
        source.paste((170, 130, 100), (140, 200, 153, 225))
        generated = Image.new('RGB', source.size, (30, 40, 50))
        generated.paste((175, 140, 115), (140, 205, 153, 230))
        with patch.object(tryon_matte.image_color, 'match_source_lighting',
                          side_effect=lambda source, generated, *_: generated):
            layer, keep, _ = tryon_matte.prepare(source, generated, source_labels,
                                                generated_labels, [self.face], ['top'])
        result = np.asarray(Image.composite(source, layer, keep))
        np.testing.assert_array_equal(result[190:230, 140:153], np.asarray(generated)[190:230, 140:153])


class Accessories(unittest.TestCase):
    """The lock knows accessories by their parsing labels: they are the look's, never covered by the photo."""

    def setUp(self):
        self.face = face_guard.Face((85, 25, 30, 40), np.array([[92, 37], [108, 37], [100, 45], [94, 54], [106, 54]], float))
        self.image = Image.new('RGB', (200, 400), (100, 100, 100))

    def prepare(self, source, generated, slots):
        return tryon_matte.prepare(self.image, self.image, source, generated, [self.face], slots)[1]

    def test_every_slot_of_a_look_has_a_region(self):
        for slot in ('top', 'top2', 'top3', 'top4', 'outer', 'outer2', 'bottom', 'legwear', 'shoes', 'hat', 'scarf', 'gloves', 'bag'):
            with self.subTest(slot=slot):
                self.assertIn(tryon_policy.composite_slot(slot), tryon_matte.labels_by_slot())

    def test_further_layers_change_what_their_first_one_does(self):
        self.assertEqual(tryon_policy.composite_slot('top3', 'Свитшот'), 'top')
        self.assertEqual(tryon_policy.composite_slot('top4', 'Платье'), 'one_piece')
        self.assertEqual(tryon_policy.composite_slot('outer2', 'Плащ'), 'long_outer')

    def test_a_bag_held_away_from_the_body_is_kept_from_the_frame(self):
        source, generated = labels(), labels()
        # Out beside the hip, parted from the body by a strip of wall.
        generated[200:250, 160:195] = 16
        keep = np.asarray(self.prepare(source, generated, ['bag', 'top']))
        self.assertTrue((keep[205:245, 165:190] == 0).all(), 'the bag is the frame\'s')
        self.assertTrue((keep[5:15, 5:15] == 255).all(), 'the far wall is the photo\'s')

    def test_a_bag_alone_is_a_look_the_lock_can_keep(self):
        source, generated = labels(), labels()
        generated[200:250, 140:170] = 16
        keep = np.asarray(self.prepare(source, generated, ['bag']))
        self.assertTrue((keep[205:245, 145:165] == 0).all())

    def test_an_accessory_the_parser_cannot_find_is_not_guessed(self):
        with self.assertRaises(ValueError):
            self.prepare(labels(), labels(), ['bag', 'top'])

    def test_a_bag_across_the_room_is_not_the_looks(self):
        source, generated = labels(), labels()
        generated[200:250, 140:170] = 16
        generated[5:20, 5:20] = 16
        keep = np.asarray(self.prepare(source, generated, ['bag']))
        self.assertTrue((keep[8:17, 8:17] == 255).all())

    def test_only_a_bag_on_the_person_counts_as_found(self):
        # A bag on a chair across the room, some five face heights from the person.
        source = np.pad(labels(), ((0, 0), (0, 300)))
        generated = source.copy()
        generated[300:340, 440:490] = 16
        image = Image.new('RGB', (500, 400), (100, 100, 100))
        with self.assertRaises(ValueError):
            tryon_matte.prepare(image, image, source, generated, [self.face], ['bag', 'top'])
        generated[200:250, 145:170] = 16
        tryon_matte.prepare(image, image, source, generated, [self.face], ['bag', 'top'])

    def test_gloves_are_not_looked_for_the_hands_are_in_the_body(self):
        # The parsing has no glove label: hands are arms with or without gloves, so nothing is checked for them.
        source, generated = labels(), labels()
        self.assertFalse(np.isin(generated, [14, 15]).any())
        keep = np.asarray(self.prepare(source, generated, ['gloves', 'top']))
        self.assertEqual(keep.shape, source.shape)

    def test_a_hat_is_not_covered_by_the_photos_head(self):
        source, generated = labels(), labels()
        source[10:30, 85:115] = 2
        generated[8:32, 82:118] = 1
        keep = np.asarray(self.prepare(source, generated, ['hat']))
        self.assertTrue((keep[12:24, 88:112] == 0).all())
