"""cutout_tidy: the cut-out the app shows is trimmed, loses its halo and stands upright (clothes only); odd input is
returned as it came. /garment-tidy tidies a garment the app already has, without fal and without waiting for models."""
import asyncio
import time
import unittest
from io import BytesIO
from unittest.mock import patch

import numpy as np
from fastapi import HTTPException, UploadFile
from PIL import Image
from rembg.bg import naive_cutout

import cutout_tidy as ct


def garment(size=(140, 400), canvas=(700, 800), colour=(40, 90, 160), lean=0.0):
    """A rectangle `size` in the middle of a transparent canvas, turned `lean` degrees counter-clockwise."""
    image = Image.new('RGBA', canvas, (0, 0, 0, 0))
    x, y = (canvas[0] - size[0]) // 2, (canvas[1] - size[1]) // 2
    image.paste(colour + (255,), (x, y, x + size[0], y + size[1]))
    return image.rotate(lean, Image.Resampling.BICUBIC) if lean else image


def shirt(lean=0.0):
    """A T-shaped top (body and sleeves), mirror-symmetric when upright."""
    image = Image.new('RGBA', (900, 900), (0, 0, 0, 0))
    image.paste((200, 60, 60, 255), (330, 250, 570, 700))
    image.paste((200, 60, 60, 255), (220, 250, 680, 360))
    return image.rotate(lean, Image.Resampling.BICUBIC) if lean else image


def opaque(image):
    return np.asarray(image.getchannel('A')) > 128


class Straighten(unittest.TestCase):

    def test_a_leaning_garment_stands_upright(self):
        for lean in (12, -20, 7.5, 28):
            with self.subTest(lean=lean):
                out, meta = ct.tidy_cutout(garment(lean=lean), 'Брюки')
                self.assertTrue(meta['tidied'])
                self.assertAlmostEqual(meta['rotatedDeg'], -lean, delta=1.0)
                # Upright: the garment's box is the rectangle again.
                x0, y0, x1, y1 = out.getchannel('A').point(lambda value: 255 if value > 128 else 0).getbbox()
                self.assertAlmostEqual((y1 - y0) / (x1 - x0), 400 / 140, delta=0.15)

    def test_a_top_with_sleeves_stands_upright_by_its_symmetry(self):
        out, meta = ct.tidy_cutout(shirt(15), 'Рубашка')
        self.assertAlmostEqual(meta['rotatedDeg'], -15, delta=1.0)
        self.assertAlmostEqual(ct.symmetry_of(out.getchannel('A'))[0], 0, delta=1.0)

    def test_a_wide_garment_is_levelled_not_stood_on_end(self):
        out, meta = ct.tidy_cutout(garment(size=(420, 220), lean=10), 'Шорты')
        self.assertAlmostEqual(meta['rotatedDeg'], -10, delta=1.0)
        self.assertGreater(out.width, out.height)

    def test_shoes_bags_and_accessories_are_never_turned(self):
        for category in ('Кроссовки', 'Туфли', 'Обувь', 'Сумка', 'Сумки', 'Шапка', 'Аксессуары', 'Ремни', '', 'что-то новое'):
            with self.subTest(category=category):
                out, meta = ct.tidy_cutout(garment(lean=15), category)
                self.assertTrue(meta['tidied'])
                self.assertEqual(meta['rotatedDeg'], 0)

    def test_sections_and_categories_both_count(self):
        for category in ('Верх', 'Низ', 'Верхняя одежда', 'Платья', 'Платье', 'Куртка', 'Юбка', ' Футболка '):
            with self.subTest(category=category):
                self.assertTrue(ct.straightens(category))

    def test_a_slight_or_a_steep_lean_is_left_alone(self):
        for lean in (1.5, 40):
            with self.subTest(lean=lean):
                self.assertEqual(ct.tidy_cutout(garment(lean=lean), 'Брюки')[1]['rotatedDeg'], 0)

    def test_an_upright_garment_is_not_turned(self):
        self.assertEqual(ct.tidy_cutout(shirt(), 'Рубашка')[1]['rotatedDeg'], 0)

    def test_a_round_shape_is_not_turned(self):
        disc = Image.new('RGBA', (600, 600), (0, 0, 0, 0))
        from PIL import ImageDraw
        ImageDraw.Draw(disc).ellipse((100, 120, 480, 470), fill=(10, 10, 10, 255))
        ImageDraw.Draw(disc).ellipse((150, 150, 260, 230), fill=(0, 0, 0, 0))  # not symmetric, not elongated
        self.assertEqual(ct.tidy_cutout(disc.rotate(14), 'Свитер')[1]['rotatedDeg'], 0)

    def test_turning_does_not_darken_the_edge(self):
        out, _ = ct.tidy_cutout(garment(colour=(250, 250, 250), lean=12), 'Брюки')
        array = np.asarray(out)
        edge = (array[..., 3] > 32) & (array[..., 3] < 255)
        self.assertTrue(edge.any())
        self.assertGreater(array[edge][:, :3].min(), 225)


class Halo(unittest.TestCase):

    def test_a_bright_rim_around_the_garment_goes(self):
        image = garment(size=(300, 500), colour=(40, 40, 40))
        x0, y0, x1, y1 = image.getbbox()
        rimmed = Image.new('RGBA', image.size, (0, 0, 0, 0))
        rimmed.paste((240, 240, 240, 255), (x0 - 1, y0 - 1, x1 + 1, y1 + 1))
        rimmed.alpha_composite(image)
        out, meta = ct.tidy_cutout(rimmed, '')
        array = np.asarray(out)
        seen = array[..., 3] > 32
        self.assertLess(array[seen][:, :3].max(), 60)
        # Without visible loss: the garment keeps all but a few pixels at each side.
        ys, xs = np.nonzero(array[..., 3] > 128)
        self.assertGreaterEqual(xs.max() - xs.min() + 1, 300 - 2 * (ct.halo_radius(502) + 1))
        self.assertGreaterEqual(ys.max() - ys.min() + 1, 500 - 2 * (ct.halo_radius(502) + 1))

    def test_a_premultiplied_rembg_edge_loses_its_dark_and_floor_coloured_rim(self):
        # A white garment on a brown floor, cut like rembg does: a mask from a small copy, grown and scaled back up,
        # applied with naive_cutout (the soft edge darkened by its alpha).
        photo = Image.new('RGB', (800, 1000), (120, 90, 60))
        photo.paste((250, 250, 250), (250, 200, 550, 800))
        mask = Image.new('L', (800, 1000), 0)
        mask.paste(255, (248, 198, 552, 802))
        mask = mask.resize((256, 320), Image.Resampling.BILINEAR).resize((800, 1000), Image.Resampling.BILINEAR)
        cut = naive_cutout(photo, mask)
        before = np.asarray(cut)
        self.assertLess(before[before[..., 3] > 32][:, :3].min(), 100)
        out, _ = ct.tidy_cutout(cut, 'Юбка')
        array = np.asarray(out)
        self.assertGreater(array[array[..., 3] > 32][:, :3].min(), 225)

    def test_a_strap_thinner_than_the_erosion_is_kept(self):
        dress = garment(size=(300, 500), canvas=(600, 800), colour=(30, 120, 60))
        dress.paste((30, 120, 60, 255), (200, 60, 203, 160))
        out, _ = ct.tidy_cutout(dress, 'Платье')
        alpha = np.asarray(out.getchannel('A'))
        # The strap still runs from the top of the picture to the dress, with no gap.
        column = np.nonzero(alpha[alpha.shape[0] // 20] > 128)[0]
        self.assertEqual(len(column), 3)
        self.assertTrue((alpha[:alpha.shape[0] // 3, column[1]] > 128).sum() > 90)

    def test_transparent_pixels_carry_no_colour(self):
        out, _ = ct.tidy_cutout(garment(lean=12), 'Брюки')
        array = np.asarray(out)
        self.assertEqual(int(array[array[..., 3] == 0][:, :3].max()), 0)


class TrimAndMeta(unittest.TestCase):

    def test_trimmed_to_the_garment_with_a_small_margin(self):
        out, meta = ct.tidy_cutout(garment(size=(200, 400), canvas=(1000, 1000)), '')
        self.assertEqual((meta['w'], meta['h']), out.size)
        box = out.getchannel('A').point(lambda value: 255 if value > 32 else 0).getbbox()
        margin = round(400 * ct.MARGIN)
        self.assertLessEqual(abs(box[0] - margin), 2)
        self.assertLessEqual(abs(out.height - box[3] - margin), 2)
        self.assertLess(out.width, 230)

    def test_fill_is_the_garments_share_of_the_box(self):
        out, meta = ct.tidy_cutout(garment(size=(200, 400), canvas=(1000, 1000)), '')
        expected = np.asarray(out.getchannel('A'), dtype=np.float64).mean() / 255
        self.assertAlmostEqual(meta['fill'], round(expected, 3), places=3)
        self.assertGreater(meta['fill'], 0.8)
        # A sparse shape fills less of its box.
        ring = Image.new('RGBA', (500, 500), (0, 0, 0, 0))
        from PIL import ImageDraw
        ImageDraw.Draw(ring).ellipse((50, 50, 450, 450), outline=(0, 0, 0, 255), width=30)
        self.assertLess(ct.tidy_cutout(ring, 'Сумка')[1]['fill'], 0.35)

    def test_the_input_is_never_changed(self):
        image = garment(lean=12)
        before = image.tobytes()
        ct.tidy_cutout(image, 'Брюки')
        self.assertEqual(image.tobytes(), before)


class OddInput(unittest.TestCase):

    def untouched(self, image, category=''):
        out, meta = ct.tidy_cutout(image, category)
        self.assertIs(out, image)
        self.assertIs(meta['tidied'], False)
        self.assertEqual(meta['rotatedDeg'], 0)
        return meta

    def test_empty_tiny_opaque_or_not_an_image(self):
        self.untouched(Image.new('RGBA', (300, 300), (0, 0, 0, 0)))
        self.untouched(Image.new('RGBA', (8, 8), (255, 0, 0, 255)))
        speck = Image.new('RGBA', (300, 300), (0, 0, 0, 0)); speck.putpixel((10, 10), (255, 0, 0, 255))
        self.untouched(speck)
        meta = self.untouched(Image.new('RGBA', (300, 200), (255, 0, 0, 255)), 'Брюки')
        self.assertEqual((meta['w'], meta['h'], meta['fill']), (300, 200, 1.0))
        self.untouched(Image.new('RGB', (300, 200), (255, 0, 0)), 'Брюки')
        self.untouched(None)
        self.untouched('not an image')

    def test_other_modes_with_alpha_are_tidied(self):
        image = garment(lean=12).convert('LA')
        out, meta = ct.tidy_cutout(image, 'Брюки')
        self.assertTrue(meta['tidied'])
        self.assertEqual(out.mode, 'RGBA')

    def test_a_failure_inside_returns_the_input(self):
        image = garment()
        with patch.object(ct, '_morph', side_effect=MemoryError()):
            out, meta = ct.tidy_cutout(image, 'Брюки')
        self.assertIs(out, image)
        self.assertIs(meta['tidied'], False)


class Speed(unittest.TestCase):

    def test_a_1600_px_cut_out_is_quick(self):
        image = shirt(15).resize((1600, 1600), Image.Resampling.BILINEAR)
        ct.tidy_cutout(image, 'Рубашка')
        took = min(self.timed(image) for _ in range(3))
        print(f"\ntidy_cutout 1600 px, turned: {took * 1000:.0f} ms", flush=True)
        # 150 ms on an idle CPU; the bound leaves room for a box shared with other work.
        self.assertLess(took, 0.6)

    @staticmethod
    def timed(image):
        started = time.perf_counter()
        ct.tidy_cutout(image, 'Рубашка')
        return time.perf_counter() - started


def upload(image, fmt='PNG'):
    buffer = BytesIO()
    image.save(buffer, fmt)
    return UploadFile(file=BytesIO(buffer.getvalue()), filename='item.' + fmt.lower())


class GarmentTidy(unittest.IsolatedAsyncioTestCase):

    def setUp(self):
        import app
        self.app = app

    def picture(self, data_url):
        self.assertTrue(data_url.startswith('data:image/png;base64,'))
        return Image.open(BytesIO(self.app._data_url_to_bytes(data_url)[0]))

    async def call(self, image, category='Брюки', fmt='PNG'):
        with patch.object(self.app.access, 'throttle') as throttle, \
                patch.object(self.app.fal_tryon, '_generate_one') as fal:
            result = await self.app.garment_tidy(upload(image, fmt), category, 'masha')
        fal.assert_not_called()
        throttle.assert_called_once_with('masha', 'garment-tidy', 30)
        return result

    async def test_a_cut_out_comes_back_tidied_with_its_meta(self):
        result = await self.call(garment(lean=12).resize((1400, 1600)))
        image = self.picture(result['image'])
        meta = result['cutoutMeta']
        self.assertEqual(image.mode, 'RGBA')
        self.assertLessEqual(max(image.size), self.app.FLAT_MAX_SIDE)
        self.assertEqual((meta['w'], meta['h']), image.size)
        self.assertTrue(meta['tidied'])
        self.assertAlmostEqual(meta['rotatedDeg'], -12, delta=1.5)
        self.assertEqual(set(meta), {'w', 'h', 'fill', 'rotatedDeg', 'tidied'})

    async def test_shoes_are_tidied_but_not_turned(self):
        result = await self.call(garment(lean=12), 'Кроссовки')
        self.assertEqual(result['cutoutMeta']['rotatedDeg'], 0)
        self.assertTrue(result['cutoutMeta']['tidied'])

    async def test_it_needs_no_models_for_a_cut_out(self):
        self.app._ANALYSIS_LOCK.acquire()
        try:
            with patch.object(self.app, '_remove_background_rgba') as rembg:
                result = await self.call(garment(lean=12))
            rembg.assert_not_called()
        finally:
            self.app._ANALYSIS_LOCK.release()
        self.assertTrue(result['cutoutMeta']['tidied'])

    async def test_a_photo_is_cut_out_first_when_the_models_are_free(self):
        def remove(content, image):
            return garment(lean=12).resize(image.size).convert('RGBA'), None
        photo = Image.new('RGB', (700, 800), (180, 160, 120))
        with patch.object(self.app, '_remove_background_rgba', side_effect=remove) as rembg:
            result = await self.call(photo, fmt='JPEG')
        rembg.assert_called_once()
        self.assertAlmostEqual(result['cutoutMeta']['rotatedDeg'], -12, delta=1.5)
        self.assertFalse(self.app._ANALYSIS_LOCK.locked())

    async def test_a_photo_with_the_models_busy_is_refused_at_once(self):
        self.app._ANALYSIS_LOCK.acquire()
        try:
            with patch.object(self.app, '_remove_background_rgba') as rembg:
                started = time.monotonic()
                with self.assertRaises(HTTPException) as caught:
                    await self.call(Image.new('RGB', (300, 300), (180, 160, 120)), fmt='JPEG')
            rembg.assert_not_called()
            self.assertLess(time.monotonic() - started, 3)
        finally:
            self.app._ANALYSIS_LOCK.release()
        self.assertEqual(caught.exception.status_code, 422)
        self.assertIn('занят', caught.exception.detail)

    async def test_a_photo_nothing_can_be_cut_from_is_refused(self):
        def remove(content, image):
            return image.convert('RGBA'), None
        with patch.object(self.app, '_remove_background_rgba', side_effect=remove):
            with self.assertRaises(HTTPException) as caught:
                await self.call(Image.new('RGB', (300, 300), (180, 160, 120)), fmt='JPEG')
        self.assertEqual(caught.exception.status_code, 422)
        self.assertFalse(self.app._ANALYSIS_LOCK.locked())

    async def test_not_a_picture_or_too_big(self):
        with patch.object(self.app.access, 'throttle'):
            with self.assertRaises(HTTPException) as caught:
                await self.app.garment_tidy(UploadFile(file=BytesIO(b'not a picture'), filename='x.png'), '', 'masha')
            self.assertEqual(caught.exception.status_code, 422)
            with self.assertRaises(HTTPException) as caught:
                await self.app.garment_tidy(UploadFile(file=BytesIO(b'x' * (15 * 1024 * 1024 + 1)), filename='x.png'), '', 'masha')
            self.assertEqual(caught.exception.status_code, 413)

    async def test_the_per_minute_bound_comes_first(self):
        with patch.object(self.app.access, 'throttle', side_effect=HTTPException(429, 'Слишком много')):
            with self.assertRaises(HTTPException) as caught:
                await self.app.garment_tidy(upload(garment()), '', 'masha')
        self.assertEqual(caught.exception.status_code, 429)

    def test_it_is_registered_behind_the_account(self):
        route = next(route for route in self.app.app.routes if getattr(route, 'path', '') == '/garment-tidy')
        self.assertIn('POST', route.methods)
        dependencies = [dependency.call for dependency in route.dependant.dependencies]
        self.assertIn(self.app.access.require_account, dependencies)


class AnalyzeAndFlatSendTheTidiedCopy(unittest.IsolatedAsyncioTestCase):
    """/analyze and /garment-flat send the tidied picture with cutoutMeta; what they keep for recognition and the
    flat's check (_PHOTO_CUTS) is the untidied cut-out, exactly as before."""

    def setUp(self):
        import app
        self.app = app
        app._PHOTO_CUTS.clear()
        app._ANALYSIS_CACHE.clear()

    def test_analyze(self):
        from types import SimpleNamespace
        app = self.app
        leaning = garment(lean=12, canvas=(600, 800))

        def remove(content, image):
            return leaning.copy(), None
        prediction = {'category': 'Брюки', 'section': 'Низ', 'needsReview': False, 'pattern': None, 'season': None,
                      'categoryCandidates': [], 'warnings': [], 'analysisSource': 'test', 'wornByPerson': False}
        buffer = BytesIO(); Image.new('RGB', (600, 800), (200, 60, 60)).save(buffer, 'JPEG')
        with patch.object(app.access, 'throttle'), patch.object(app, '_remove_background_rgba', side_effect=remove), \
                patch.object(app, 'get_classifier', return_value=SimpleNamespace(predict=lambda *a, **k: dict(prediction))):
            result = app.analyze(UploadFile(file=BytesIO(buffer.getvalue()), filename='x.jpg'), '', 'masha')
            again = app.analyze(UploadFile(file=BytesIO(buffer.getvalue()), filename='x.jpg'), '', 'masha')
        self.assertTrue(result['cutoutMeta']['tidied'])
        self.assertAlmostEqual(result['cutoutMeta']['rotatedDeg'], -12, delta=1.5)
        picture = Image.open(BytesIO(app._data_url_to_bytes(result['bgRemovedBase64'])[0]))
        self.assertEqual((result['cutoutMeta']['w'], result['cutoutMeta']['h']), picture.size)
        # Cached with its meta.
        self.assertEqual(again['cutoutMeta'], result['cutoutMeta'])
        self.assertEqual(again['bgRemovedBase64'], result['bgRemovedBase64'])
        # The kept cut-out is rembg's own, whole and unturned.
        (_, kept), = app._PHOTO_CUTS.values()
        self.assertEqual(kept.tobytes(), leaning.tobytes())

    async def test_flat(self):
        import test_garment_flat as flat_tests
        case = flat_tests.FlatCase()
        case.setUp()
        result = await case.call(flat_tests.prediction())
        self.assertTrue(result['cutoutMeta']['tidied'])
        self.assertEqual(result['cutoutMeta']['rotatedDeg'], 0)
        picture = case.picture(result['image'])
        self.assertEqual((result['cutoutMeta']['w'], result['cutoutMeta']['h']), picture.size)


if __name__ == '__main__':
    unittest.main()
