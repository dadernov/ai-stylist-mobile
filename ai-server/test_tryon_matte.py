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
            tryon_matte.prepare(None, None, None, None, [], ['bag'])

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
