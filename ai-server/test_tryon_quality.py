import os
from io import BytesIO
import unittest
import tempfile
from unittest.mock import AsyncMock, patch
from PIL import Image, ImageCms, ImageDraw
import numpy as np
from fastapi import UploadFile

import app
import face_guard
import tryon_frame
import tryon_policy
import image_color
from test_face_guard import face
from test_tryon_composite import person


def upload():
    data = BytesIO(); Image.new('RGB', (80, 160), 'white').save(data, format='PNG'); data.seek(0)
    return UploadFile(file=data, filename='photo.png')


def face_core(size):
    """Eyes, nose and mouth of test_face_guard.face(), a little inside the face: always the photo's own pixels."""
    x, y, w, h = face().box
    core = np.zeros((size[1], size[0]), bool)
    core[int(y + .2 * h):int(y + .85 * h), int(x + .2 * w):int(x + .8 * w)] = True
    return core


def photo_bytes(image):
    data = BytesIO()
    image.save(data, format='PNG')
    return data.getvalue()


class QualityPolicy(unittest.TestCase):
    def setUp(self):
        self.labels = (np.asarray(person()[0].getchannel('A')) > 0).astype(np.uint8) * 4
        self.labels[32:114, 162:239] = 11
        parsing = patch.object(app.footwear_guard, 'parse', return_value=self.labels)
        parsing.start()
        self.addCleanup(parsing.stop)
        lighting = patch.object(app.image_color, 'match_source_lighting', side_effect=lambda source, generated, *args: generated)
        lighting.start()
        self.addCleanup(lighting.stop)
        patcher = patch.object(app.tryon_matte, 'prepare', wraps=app.tryon_matte.prepare)
        self.matte = patcher.start()
        self.addCleanup(patcher.stop)

    def test_shifted_coat_is_composed_with_exact_source_face_and_background(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        generated = Image.new('RGB', cutout.size, (20, 140, 30))
        prepared = (source, cutout, [face()], self.labels)
        with patch.object(face_guard, 'detect_faces', return_value=[face(offset=(10, 8))]), \
             patch.object(app, '_silhouette', return_value=cutout):
            result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], prepared)
        self.assertEqual(status, 'composed')
        # The head is laid in along the face restore's seam: the face itself is the photo's own pixels,
        # where it meets hair, neck and collar the seam decides.
        core = face_core(source.size)
        np.testing.assert_array_equal(np.asarray(result)[core], np.asarray(source)[core])
        np.testing.assert_array_equal(np.asarray(result)[:, :30], np.asarray(source)[:, :30])
        self.assertEqual(result.getpixel((200, 710)), generated.getpixel((200, 710)))
        self.assertEqual(self.matte.call_args.args[5], ['long_outer'])
        self.assertEqual(self.matte.call_args.args[3].shape, self.labels.shape)

    def test_the_head_mask_is_still_there_without_the_seam(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        generated = Image.new('RGB', cutout.size, (20, 140, 30))
        prepared = (source, cutout, [face()], self.labels)
        with patch.dict(os.environ, {'AI_TRYON_LOCK_HEAD_SEAM': 'false'}), \
                patch.object(face_guard, 'detect_faces', return_value=[face(offset=(10, 8))]), \
                patch.object(app, '_silhouette', return_value=cutout):
            result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], prepared)
        self.assertEqual(status, 'composed')
        protected = np.asarray(face_guard.protected_head_mask(face(), source.size, self.labels, self.labels)) == 255
        np.testing.assert_array_equal(np.asarray(result)[protected], np.asarray(source)[protected])
        x, y, w, h = map(int, face().box)
        np.testing.assert_array_equal(np.asarray(result)[y:y+h, x:x+w], np.asarray(source)[y:y+h, x:x+w])

    def test_a_head_the_seam_cannot_place_falls_back_to_the_head_mask(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        generated = Image.new('RGB', cutout.size, (20, 140, 30))
        with patch.object(face_guard, 'detect_faces', return_value=[face()]), \
                patch.object(face_guard, 'transplant_face', side_effect=face_guard.AlignmentError('face-transplant-mismatch')), \
                patch.object(app, '_silhouette', return_value=cutout):
            result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], (source, cutout, [face()], self.labels))
        self.assertEqual(status, 'composed')
        protected = np.asarray(face_guard.protected_head_mask(face(), source.size, self.labels, self.labels)) == 255
        np.testing.assert_array_equal(np.asarray(result)[protected], np.asarray(source)[protected])

    def test_refined_matte_is_used_after_alignment(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, 'red')
        generated = Image.new('RGB', cutout.size, 'green')
        keep = Image.new('L', source.size)
        ImageDraw.Draw(keep).rectangle((180, 690, 220, 735), fill=255)
        self.matte.return_value = (generated, keep, self.labels)
        with patch.object(face_guard, 'detect_faces', return_value=[face()]), patch.object(app, '_silhouette', return_value=cutout):
            result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], (source, cutout, [face()], self.labels))
        self.assertEqual(status, 'composed')
        self.assertEqual(result.getpixel((200, 710)), source.getpixel((200, 710)))
        self.assertEqual(result.getpixel((200, 600)), generated.getpixel((200, 600)))

    def test_generated_margins_are_removed_without_stretching(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        narrow = Image.new('RGB', source.size, (20, 140, 30))
        ImageDraw.Draw(narrow).rectangle((190, 400, 210, 700), fill=(40, 40, 200))
        for size, origin in [((600, 800), (100, 0)), ((400, 1100), (0, 150))]:
            with self.subTest(size=size):
                generated = Image.new('RGB', size, 'white')
                generated.paste(narrow, origin)
                with patch.object(face_guard, 'detect_faces', return_value=[face()]) as detect, \
                     patch.object(app, '_silhouette', return_value=cutout):
                    result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], (source, cutout, [face()], self.labels))
                self.assertEqual(status, 'composed')
                np.testing.assert_array_equal(detect.call_args.args[0], narrow)
                self.assertEqual(result.getpixel((200, 680)), (40, 40, 200))
                self.assertEqual(result.getpixel((185, 680)), (20, 140, 30))
                self.assertEqual(result.getpixel((200, 80)), source.getpixel((200, 80)))
                np.testing.assert_array_equal(np.asarray(result)[:, :30], np.asarray(source)[:, :30])

    def test_provider_frame_on_its_own_canvas_is_cropped_back_not_zoomed(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        padded, box = tryon_frame.pad(source)
        self.assertGreater(padded.width, source.width)
        generated = Image.new('RGB', (padded.width * 2, padded.height * 2), (20, 140, 30))
        ImageDraw.Draw(generated).rectangle(((190 + box[0]) * 2, 800, (210 + box[0]) * 2 + 1, 1400), fill=(40, 40, 200))
        with patch.object(face_guard, 'detect_faces', return_value=[face()]) as detect, \
             patch.object(app, '_silhouette', return_value=cutout):
            result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], (source, cutout, [face()], self.labels))
        self.assertEqual(status, 'composed')
        self.assertEqual(detect.call_args.args[0].size, source.size)
        self.assertEqual(result.getpixel((200, 680)), (40, 40, 200))
        self.assertEqual(result.getpixel((185, 680)), (20, 140, 30))
        self.assertEqual(result.getpixel((200, 80)), source.getpixel((200, 80)))

    def test_a_bag_the_parsing_cannot_find_hands_the_frame_to_the_fallback(self):
        # Aligned, but no bag (16) in the parsing: the matte cannot keep it, and the paid frame goes to the
        # face restore with the user's face rather than becoming an error.
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        generated = Image.new('RGB', cutout.size, (20, 140, 30))
        self.assertFalse((self.labels == 16).any())
        with patch.object(face_guard, 'detect_faces', return_value=[face()]), patch.object(app, '_silhouette', return_value=cutout), \
                self.assertRaises(app.AlignmentRejected) as context:
            app._apply_identity_lock(photo_bytes(source), generated, ['bag'], (source, cutout, [face()], self.labels))
        self.assertEqual(self.matte.call_args.args[5], ['bag'])
        self.assertEqual(context.exception.frame.size, source.size)
        self.assertEqual(context.exception.frame.getpixel((10, 10)), (20, 140, 30))
        self.assertIsInstance(context.exception.__cause__, ValueError)

    def test_any_failure_of_the_head_seam_falls_back_to_the_head_mask(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size, (180, 80, 60))
        generated = Image.new('RGB', cutout.size, (20, 140, 30))
        for failure in (RuntimeError('Face protection model is not installed'), IndexError('list index out of range')):
            with self.subTest(failure=type(failure).__name__), \
                    patch.object(face_guard, 'detect_faces', return_value=[face()]), \
                    patch.object(face_guard, 'transplant_face', side_effect=failure), \
                    patch.object(app, '_silhouette', return_value=cutout):
                result, status = app._apply_identity_lock(photo_bytes(source), generated, ['long_outer'], (source, cutout, [face()], self.labels))
            self.assertEqual(status, 'composed')
            protected = np.asarray(face_guard.protected_head_mask(face(), source.size, self.labels, self.labels)) == 255
            np.testing.assert_array_equal(np.asarray(result)[protected], np.asarray(source)[protected])

    def test_rejected_alignment_carries_the_fitted_frame_for_the_fallback(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size)
        with patch.object(face_guard, 'detect_faces', return_value=[face(offset=(90, 0))]), \
             patch.object(app, '_silhouette'), self.assertRaises(app.AlignmentRejected) as context:
            app._apply_identity_lock(b'photo', Image.new('RGB', (600, 800), 'green'), ['long_outer'], (source, cutout, [face()], self.labels))
        self.assertEqual(context.exception.frame.size, source.size)
        self.assertEqual(context.exception.frame.getpixel((10, 10)), (0, 128, 0))

    def test_actual_movement_is_still_rejected_after_margin_removal(self):
        cutout, _ = person()
        source = Image.new('RGB', cutout.size)
        with patch.object(face_guard, 'detect_faces', return_value=[face(offset=(90, 0))]), \
             patch.object(app, '_silhouette') as segment, self.assertRaisesRegex(ValueError, 'совместить'):
            app._apply_identity_lock(b'photo', Image.new('RGB', (600, 800)), ['long_outer'], (source, cutout, [face()], self.labels))
        segment.assert_not_called()

    def test_png_cache_has_a_byte_limit(self):
        app._TRYON_LOOK_CACHE.clear()
        result = {'outputUrl': 'x' * 200, 'status': 'succeeded'}
        with patch.dict(os.environ, {'TRYON_LOOK_CACHE_MAX_BYTES': '400'}):
            app._set_cached_tryon_look('first', result)
            app._set_cached_tryon_look('second', result)
        self.assertIsNone(app._get_cached_tryon_look('first'))
        self.assertIsNotNone(app._get_cached_tryon_look('second'))
        app._TRYON_LOOK_CACHE.clear()

    def test_full_resolution_head_detail_is_not_replaced_by_thumbnail(self):
        cutout, _ = person()
        rng = np.random.default_rng(7)
        source = Image.fromarray(rng.integers(0, 256, (2400, 1200, 3), dtype=np.uint8))
        working = source.resize(cutout.size)
        generated = Image.new('RGB', cutout.size, 'green')
        with patch.object(face_guard, 'detect_faces', return_value=[face()]), patch.object(app, '_silhouette', return_value=cutout):
            result, status = app._apply_identity_lock(photo_bytes(source), generated, ['top'], (working, cutout, [face()], self.labels))
        self.assertEqual(status, 'composed')
        self.assertEqual(result.size, source.size)
        mask = Image.fromarray(face_core(working.size).astype(np.uint8) * 255).resize(source.size, Image.Resampling.NEAREST)
        protected = np.asarray(mask) == 255
        np.testing.assert_array_equal(np.asarray(result)[protected], np.asarray(source)[protected])
        self.assertEqual(result.getpixel((600, 750)), (0, 128, 0))
        self.assertEqual(result.info['icc_profile'], image_color.SRGB_BYTES)


class PoseCheck(unittest.TestCase):
    """The retry asks how far the person moved in the photo's scene, not on the frame."""

    def setUp(self):
        rng = np.random.default_rng(3)
        pixels = np.full((800, 400, 3), 128, np.uint8)
        for _ in range(500):
            x, y = rng.integers(0, 400), rng.integers(0, 800)
            w, h = rng.integers(6, 30, 2)
            pixels[y:y + h, x:x + w] = rng.integers(0, 256, 3)
        pixels[60:700, 165:235] = (200, 180, 160)
        self.source = Image.fromarray(pixels)
        self.labels = np.zeros((800, 400), np.uint8)
        self.labels[60:700, 165:235] = 4
        self.labels[64:114, 180:220] = 11
        self.prepared = (self.source, None, [face()], self.labels)

    def check(self, generated, landmarks):
        moved = face_guard.Face(face().box, landmarks)
        with patch.object(face_guard, 'detect_faces', return_value=[moved]):
            return app._pose_check(self.prepared, generated)

    def test_a_whole_frame_moved_and_zoomed_together_is_not_a_moved_person(self):
        # Room and person zoomed 8% and shifted together, within what the lock registers: the person
        # stands where they stood in the scene. Measured on the frame as it came, the head looks moved.
        import cv2
        matrix = cv2.getRotationMatrix2D((200., 400.), 0., 1.08)
        matrix[:, 2] += (10., -8.)
        generated = Image.fromarray(cv2.warpAffine(np.asarray(self.source), matrix, (400, 800), borderMode=cv2.BORDER_REFLECT))
        landmarks = face().landmarks @ matrix[:, :2].T + matrix[:, 2]
        self.assertGreater(face_guard.pose_drift(face(), landmarks, (400, 800)), 1, 'unregistered it would be retried')
        result = self.check(generated, landmarks)
        self.assertTrue(result.registered)
        self.assertLess(result.drift, .5)

    def test_a_person_moved_in_a_still_room_is(self):
        pixels = np.asarray(self.source).copy()
        person = pixels[50:700, 160:240].copy()
        pixels[50:700, 160:240] = pixels[50:700, 60:140]
        pixels[80:730, 200:280] = person
        result = self.check(Image.fromarray(pixels), face().landmarks + (40., 30.))
        self.assertTrue(result.registered)
        self.assertGreater(result.drift, 1)

    def test_a_head_in_place_needs_no_registration(self):
        with patch.object(face_guard, 'background_transform', side_effect=AssertionError('not needed')):
            result = self.check(self.source, face().landmarks + (1., -1.))
        self.assertLess(result.drift, .3)
        self.assertFalse(result.registered)

    def test_a_scene_that_cannot_be_registered_is_measured_on_the_frame(self):
        with patch.object(face_guard, 'background_transform', return_value=None):
            result = self.check(self.source, face().landmarks * 1.0 + (0., -40.))
        self.assertFalse(result.registered)
        self.assertGreater(result.drift, 1)

    def test_no_face_on_the_frame_counts_as_moved(self):
        with patch.object(face_guard, 'detect_faces', return_value=[]):
            result = app._pose_check(self.prepared, self.source)
        self.assertEqual(result.drift, float('inf'))


class ColorHandling(unittest.TestCase):
    def test_original_resolution_respects_camera_orientation(self):
        source = Image.new('RGB', (2600, 1200), (180, 100, 65))
        exif = source.getexif()
        exif[274] = 6
        data = BytesIO()
        source.save(data, 'JPEG', exif=exif)
        full = app._working_image(data.getvalue(), max_side=None)
        working = app._working_image(data.getvalue())
        self.assertEqual(full.size, (1200, 2600))
        self.assertEqual(max(working.size), 2048)
        self.assertNotIn(274, full.getexif())

    def test_tagged_inputs_and_provider_jpeg_keep_srgb_profile(self):
        source = Image.new('RGB', (80, 160), (180, 100, 65))
        source.info['icc_profile'] = image_color.SRGB_BYTES
        data = photo_bytes(source)
        working = app._working_image(data)
        prepared = app._prepare_tryon_image_data_url(data, 'image/png', 2048, 97)
        encoded, _ = app._data_url_to_bytes(prepared)
        provider_input = Image.open(BytesIO(encoded))
        self.assertEqual(working.info['icc_profile'], image_color.SRGB_BYTES)
        self.assertEqual(provider_input.info['icc_profile'], image_color.SRGB_BYTES)
        np.testing.assert_array_equal(working, source)

    def test_profile_is_converted_not_just_relabelled(self):
        lab = ImageCms.ImageCmsProfile(ImageCms.createProfile('LAB'))
        source = Image.new('LAB', (4, 4), (160, 155, 110))
        source.info['icc_profile'] = lab.tobytes()
        expected = ImageCms.profileToProfile(source, lab, image_color.SRGB, outputMode='RGB')
        actual = image_color.to_srgb(source)
        np.testing.assert_array_equal(actual, expected)
        self.assertNotEqual(actual.getpixel((0, 0)), source.getpixel((0, 0)))

    def test_transparency_survives_color_conversion(self):
        source = Image.new('RGBA', (4, 4), (150, 60, 30, 71))
        source.info['icc_profile'] = image_color.SRGB_BYTES
        actual = image_color.to_srgb(source)
        self.assertEqual(actual.getpixel((0, 0)), (150, 60, 30, 71))

    def test_invalid_profile_is_not_silently_stripped(self):
        source = Image.new('RGB', (4, 4))
        source.info['icc_profile'] = b'broken profile'
        with self.assertRaisesRegex(ValueError, 'цветовой профиль'):
            app._prepare_tryon_image_data_url(photo_bytes(source), 'image/png', 2048, 97)

    def test_legacy_disabled_resize_cannot_bypass_color_normalization(self):
        source = Image.new('RGB', (4, 4), 'red')
        url = app._prepare_tryon_image_data_url(photo_bytes(source), 'image/png', 0, 97)
        content, _ = app._data_url_to_bytes(url)
        self.assertEqual(Image.open(BytesIO(content)).info['icc_profile'], image_color.SRGB_BYTES)


class ProviderPolicy(unittest.TestCase):
    def test_request_values_map_to_profiles(self):
        for value, expected in (('fast', 'draft'), ('draft', 'draft'), ('quality', 'final'), ('final', 'final'), ('', 'final'), (None, 'final')):
            self.assertEqual(tryon_policy.normalize_quality(value), expected)

    def test_long_coat_has_full_length_prompt_and_composite_zone(self):
        for category in ['Плащ', 'Тренч', 'Пальто']:
            self.assertEqual(tryon_policy.composite_slot('outer', category), 'long_outer')

    def test_dress_does_not_freeze_lower_body(self):
        self.assertEqual(tryon_policy.composite_slot('top', 'Платье'), 'one_piece')


class ApiFlow(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {'AI_QUOTA_DB': self.temp.name + '/quota.sqlite3',
                                           # The photo gate has its own tests (test_beta): these photos are stand-ins.
                                           'AI_TRYON_PHOTO_GATE': 'false'})
        self.env.start()
        app.access.reset_state_for_tests()
        # Provider URLs here are fake: fetching a layer frame fails, as it would
        # on a network error, which the pipeline must tolerate.
        self.loader = patch.object(app, '_load_image_from_url_or_data_url', AsyncMock(return_value=None))
        self.loader.start()

    def tearDown(self):
        self.loader.stop()
        app.access.reset_state_for_tests()
        self.env.stop()
        self.temp.cleanup()

    async def test_rejected_lock_returns_provider_frame_with_warning_not_error(self):
        app._TRYON_LOOK_CACHE.clear(); app._TRYON_LOOK_INFLIGHT.clear()
        frame = Image.new('RGB', (80, 160), (10, 200, 30))
        generate = AsyncMock(return_value={'status': 'succeeded', 'outputUrl': 'https://example.test/private.png'})
        rejected = AsyncMock(side_effect=app.AlignmentRejected(app.ALIGNMENT_MESSAGE, frame))
        with patch.dict(os.environ, {'FAL_KEY': 'test-key'}), patch.object(app, '_prepare_identity_source', return_value='prepared'), \
             patch.object(app.fal_tryon, 'generate', generate), patch.object(app, '_face_locked_output_url', rejected):
            result = await app.tryon_generate_look(person_file=upload(), top_file=upload(), bottom_file=None, shoes_file=None, outer_file=None,
                tuck_mode='auto', compare_mode='false', quality_mode='quality', top_category='Рубашка', outer_category='', device='fallback')
        self.assertEqual(result.get('status'), 'succeeded', result)
        self.assertFalse(result['identityLocked'])
        self.assertIn('перегенерируй', result['warning'])
        self.assertTrue(result['outputUrl'].startswith('data:image/jpeg;base64,'))
        self.assertNotIn('private', str(result))
        content, _ = app._data_url_to_bytes(result['outputUrl'])
        self.assertEqual(Image.open(BytesIO(content)).getpixel((5, 5)), (10, 200, 30))
        app._TRYON_LOOK_INFLIGHT.clear()
        with patch.dict(os.environ, {'FAL_KEY': 'test-key', 'AI_TRYON_UNLOCKED_FALLBACK': 'false'}), \
             patch.object(app, '_prepare_identity_source', return_value='prepared'), \
             patch.object(app.fal_tryon, 'generate', generate), patch.object(app, '_face_locked_output_url', rejected):
            result = await app.tryon_generate_look(person_file=upload(), top_file=upload(), bottom_file=None, shoes_file=None, outer_file=None,
                tuck_mode='auto', compare_mode='false', quality_mode='quality', top_category='Рубашка', outer_category='', device='strict')
        self.assertEqual(result.get('error'), app.ALIGNMENT_MESSAGE)

    async def test_unprotected_output_is_never_returned(self):
        with patch.object(app, '_load_image_from_url_or_data_url', AsyncMock(return_value=Image.new('RGB', (80, 160)))), \
             patch.object(app, '_apply_identity_lock', side_effect=ValueError('unsafe')):
            with self.assertRaises(ValueError):
                await app._face_locked_output_url(None, b'photo', 'https://example.test/result.png', ['top'])

    async def test_export_keeps_full_size_pixels_and_explicit_srgb(self):
        image = Image.new('RGB', (1200, 2400), (180, 100, 65))
        with patch.object(app, '_load_image_from_url_or_data_url', AsyncMock(return_value=Image.new('RGB', (600, 1200)))), \
             patch.object(app, '_apply_identity_lock', return_value=(image, 'composed')):
            url = await app._face_locked_output_url(None, b'photo', 'data:image/png;base64,mocked', ['top'])
        content, mime = app._data_url_to_bytes(url)
        result = Image.open(BytesIO(content))
        # A JPEG at 92 without chroma subsampling: the same size, profile and colour within rounding.
        self.assertEqual(mime, 'image/jpeg')
        self.assertEqual(result.size, image.size)
        self.assertEqual(result.info['icc_profile'], image_color.SRGB_BYTES)
        self.assertLessEqual(np.abs(np.asarray(result, int) - np.asarray(image, int)).max(), 3)

    async def test_mask_failure_is_reported_separately_and_logged_without_photos(self):
        image = Image.new('RGB', (400, 800))
        with patch.object(app, '_load_image_from_url_or_data_url', AsyncMock(return_value=image)), \
             patch.object(app, '_apply_identity_lock', return_value=(image, 'no-silhouette')), patch('builtins.print') as log:
            with self.assertRaisesRegex(ValueError, 'отделить одежду от фона'):
                await app._face_locked_output_url(None, b'private-photo', 'https://example.test/private-result.png', ['outer'])
        self.assertIn('no-silhouette', log.call_args.args[0])
        self.assertNotIn('private', log.call_args.args[0])

    async def test_unusable_source_is_rejected_before_paid_generation(self):
        app._TRYON_LOOK_CACHE.clear(); app._TRYON_LOOK_INFLIGHT.clear()
        generate = AsyncMock()
        with patch.dict(os.environ, {'FAL_KEY': 'test-key'}), patch.object(app, '_prepare_identity_source', side_effect=ValueError('No face')), \
             patch.object(app.fal_tryon, 'generate', generate):
            result = await app.tryon_generate_look(person_file=upload(), top_file=upload(), bottom_file=None, shoes_file=None, outer_file=None,
                tuck_mode='auto', compare_mode='false', quality_mode='quality', top_category='Рубашка', outer_category='', device='test')
        self.assertIn('error', result)
        self.assertNotIn('outputUrl', result)
        generate.assert_not_called()


if __name__ == '__main__':
    unittest.main()
