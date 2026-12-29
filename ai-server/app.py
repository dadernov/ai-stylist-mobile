import base64
import asyncio
import hashlib
from collections import OrderedDict
import json
from io import BytesIO
import math
import os
import time
import threading
import re
from contextlib import asynccontextmanager
from typing import NamedTuple

import httpx
import numpy as np
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, Request, UploadFile, HTTPException
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from starlette.datastructures import UploadFile as StarletteUploadFile
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps, UnidentifiedImageError
from rembg.bg import naive_cutout
from clothing_analysis import get_classifier, extract_palette, read_garment, CATEGORIES, SHORT_NAMES
import garment_colour
import tryon_composite
import face_guard
import footwear_guard
import tryon_policy
import body_fit
import hand_guard
import image_color
import garment_guard
import tryon_matte
import tryon_frame
import tryon_debug
import cutout_tidy
import access
import accounts
import fal_tryon
import stylist
import feedback
import style_space
import photo_check
import closet
import jobs
import support
from request_guard import RequestGuard, BoundedFormRoute

try:
    import mediapipe as mp

    POSE_AVAILABLE = True
except Exception:
    POSE_AVAILABLE = False
    mp = None

try:
    import onnxruntime  # noqa: F401

    REMBG_RUNTIME_AVAILABLE = True
except Exception:
    REMBG_RUNTIME_AVAILABLE = False

def _warm_garment_reader():
    try:
        get_classifier()._trait_text()
    except Exception as exc:
        print(f'Garment reader unavailable: {type(exc).__name__}', flush=True)


@asynccontextmanager
async def lifespan(_app):
    await asyncio.to_thread(jobs.recover_interrupted)
    # The garment reader builds its text side on first use; built now, the first try-on does not wait for it.
    threading.Thread(target=_warm_garment_reader, daemon=True).start()

    async def retention():
        while True:
            try:
                await asyncio.to_thread(jobs.expire)
            except Exception as exc:
                print(f'Retention sweep failed: {type(exc).__name__}', flush=True)
            await asyncio.sleep(1800)

    sweeper = asyncio.create_task(retention())
    try:
        yield
    finally:
        sweeper.cancel()


app = FastAPI(lifespan=lifespan)
app.router.route_class = BoundedFormRoute
app.add_middleware(RequestGuard)


@app.exception_handler(jobs.LimitReached)
async def _limit_reached(_request, exc):
    # The account's own budget is spent: the plan tells the app how much and until when.
    return JSONResponse({'detail': exc.detail, 'plan': exc.plan}, status_code=429)

# Мобильный клиент не браузер и Origin не присылает, поэтому по умолчанию не
# открываем API ни одному сайту. Нужен веб-клиент — перечисли его в
# AI_ALLOWED_ORIGINS. Куки не используются, значит и credentials не нужны.
_allowed_origins = [origin.strip() for origin in os.getenv("AI_ALLOWED_ORIGINS", "").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Session-Token"]
)

# Застёгнутый слой полностью скрывает то, что под ним; открытый — нет.
COVERING_OUTERWEAR = {"Пуховик", "Парка", "Пальто", "Шуба", "Тренч", "Плащ"}
# Платье и комбинезон — отдельная категория: как «верх» они садятся
# по линии талии и обрезаются.
ONE_PIECE_GARMENTS = {"Платье", "Сарафан", "Комбинезон"}

_TRYON_LOOK_CACHE: dict[str, dict] = {}
_TRYON_LOOK_INFLIGHT: dict[str, asyncio.Task] = {}
_TRYON_LOOK_LOCK = asyncio.Lock()


class _TryOnQueue:
    """Runs AI_MAX_ACTIVE_TRYONS looks at once; the rest wait in order and see their place.

    Waiting on the provider costs the server little, the photo work around it
    a few seconds of CPU; jobs.start caps how many may wait at all.
    """

    def __init__(self):
        self.running = 0
        self.waiting = []  # [future, publish(position)] in arrival order

    @staticmethod
    def limit():
        return max(1, _env_int('AI_MAX_ACTIVE_TRYONS', 2))

    async def acquire(self, publish):
        if self.running < self.limit() and not self.waiting:
            self.running += 1
            return
        entry = [asyncio.get_running_loop().create_future(), publish]
        self.waiting.append(entry)
        await publish(len(self.waiting))
        try:
            await entry[0]
        except asyncio.CancelledError:
            if entry in self.waiting:
                self.waiting.remove(entry)
            elif entry[0].done() and not entry[0].cancelled():
                self.release()
            raise

    def release(self):
        self.running = max(0, self.running - 1)
        while self.waiting and self.running < self.limit():
            future, _ = self.waiting.pop(0)
            if not future.done():
                self.running += 1
                future.set_result(None)
        if self.waiting:
            asyncio.get_running_loop().create_task(self._announce())

    async def _announce(self):
        for position, (_, publish) in enumerate(list(self.waiting), start=1):
            await publish(position)


_TRYON_QUEUE = _TryOnQueue()


async def _publish_queue_place(device, job_id, position):
    # Best effort, as every progress write: a failed one never fails the look.
    try:
        await asyncio.to_thread(jobs.progress, device, job_id, {'progress': {
            'done': [], 'pending': [], 'stage': 'queue', 'position': position, 'total': 1}})
    except Exception as exc:
        print(f'Try-on queue progress unavailable: {type(exc).__name__}', flush=True)
# One lock for every recognition on this box's models (rembg + SigLIP): /analyze and the flat card picture.
# On one CPU two at once only make both slow and push the box into swap.
_ANALYSIS_LOCK = threading.Lock()
_ANALYSIS_CACHE = {}
# The photos /analyze has just cut out, by their bytes: /garment-flat reads the same photo right after.
# A few full-size images; one evicted is simply cut out again.
_PHOTO_CUTS = OrderedDict()
_PHOTO_CUTS_SIZE = 3
# The category /analyze has read for a photo (by its bytes and section hint), published as soon as it is
# known, before the colours and the cut-out picture: a flat started alongside it (/garment-flat only_for)
# waits for it to know whether it is wanted at all. None: /analyze could not read the photo (or was busy).
# Kept with the time it was published: a category stays true for the same bytes, a None only for this attempt.
_EARLY_CATEGORY = OrderedDict()
_EARLY_CATEGORY_SIZE = 24
_EARLY_CATEGORY_LOCK = threading.Lock()
_REMBG_LOCK = threading.Lock()
_rembg_session = None


def clamp(value, min_value, max_value):
    return max(min_value, min(value, max_value))


# zlib level 4 instead of PNG's default 6 for the cut-outs /analyze and /garment-flat send: 0.06 s instead of
# 0.13 s for a 1280 px garment, the file 6% bigger (perf/ANALYZE_PERF.md).
CUTOUT_PNG_LEVEL = 4


def _image_to_data_url(image: Image.Image, fmt="PNG", **options):
    buff = BytesIO()
    image.save(buff, format=fmt, **options)
    b64 = base64.b64encode(buff.getvalue()).decode("utf-8")
    return f"data:image/{fmt.lower()};base64,{b64}"


def _bytes_to_data_url(content: bytes, mime_type: str):
    b64 = base64.b64encode(content).decode("utf-8")
    return f"data:{mime_type};base64,{b64}"


def _env_bool(name: str, default: bool = False):
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int):
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


def _env_float(name: str, default: float):
    try:
        return float(os.getenv(name, str(default)))
    except ValueError:
        return default


def _data_url_to_bytes(data_url: str):
    if not data_url.startswith("data:") or "," not in data_url:
        return None
    header, raw = data_url.split(",", 1)
    mime_type = header.split(";")[0].replace("data:", "") or "image/jpeg"
    try:
        return base64.b64decode(raw), mime_type
    except Exception:
        return None


def _prepare_tryon_image_data_url(content: bytes, mime_type: str, max_side: int, jpeg_quality: int):
    max_side = min(max_side, 2048) if max_side > 0 else 2048
    try:
        source = Image.open(BytesIO(content))
        _check_image_size(source)
        source.draft('RGB', (min(max_side, 2048), min(max_side, 2048)))
        image = image_color.to_srgb(ImageOps.exif_transpose(source))
        max_side = min(max_side, 2048)
        if max(image.size) > max_side:
            image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)

        canvas = Image.new("RGB", image.size, (255, 255, 255))
        if image.mode in ("RGBA", "LA") or ("transparency" in image.info):
            rgba = image.convert("RGBA")
            canvas.paste(rgba, mask=rgba.split()[-1])
        else:
            canvas = image.convert("RGB")

        buff = BytesIO()
        canvas.save(buff, format="JPEG", quality=jpeg_quality, optimize=True, icc_profile=image_color.SRGB_BYTES)
        return _bytes_to_data_url(buff.getvalue(), "image/jpeg")
    except ValueError:
        raise
    except Exception as exc:
        # Never forward the original bytes: they may carry EXIF location tags.
        raise ValueError('Не удалось прочитать фото вещи. Выбери другое фото.') from exc


async def _load_image_from_url_or_data_url(client: httpx.AsyncClient, source: str):
    try:
        if source.startswith('data:') and len(source) > MAX_UPLOAD_BYTES * 4 // 3 + 128:
            raise ValueError('Generated image exceeds byte limit')
        decoded = _data_url_to_bytes(source)
        if decoded:
            content, _mime_type = decoded
            return await asyncio.to_thread(_working_image, content)
        if source.startswith("http://") or source.startswith("https://"):
            content = bytearray()
            async with client.stream('GET', source) as res:
                res.raise_for_status()
                async for chunk in res.aiter_bytes():
                    if len(content) + len(chunk) > MAX_UPLOAD_BYTES:
                        raise ValueError('Generated image exceeds byte limit')
                    content.extend(chunk)
            return await asyncio.to_thread(_working_image, content)
    except Exception as exc:
        print(f"Failed to load generated image for face lock: {type(exc).__name__}")
    return None


ALIGNMENT_MESSAGE = 'Не удалось точно совместить примерку с исходным фото. Лицо и фон не изменены; попробуй повторить примерку.'
LAYERS_WARNING = 'Верхние слои не удалось надеть, показан базовый образ. Попробуй перегенерировать.'
UNLOCKED_WARNING = ('Лицо и фон не удалось защитить пиксель в пиксель, поэтому показан кадр генератора целиком. '
                    'Если лицо или фон изменились, перегенерируй.')


class AlignmentRejected(ValueError):
    """The provider frame could not be locked to the photo.

    `frame` is that frame already in the photo's coordinates, so a caller may
    still show it with an explicit warning instead of discarding paid work.
    """

    def __init__(self, message, frame=None):
        super().__init__(message)
        self.frame = frame


def _prepare_provider_frame(content: bytes, max_side: int, jpeg_quality: int, ratio=tryon_frame.PROVIDER_RATIO):
    """The photo on the provider's own canvas, so its result maps back 1:1."""
    padded, _ = tryon_frame.pad(_working_image(content, max_side=min(max_side, 2048) if max_side > 0 else 2048), ratio)
    buff = BytesIO()
    padded.convert('RGB').save(buff, format='JPEG', quality=jpeg_quality, optimize=True, icc_profile=image_color.SRGB_BYTES)
    return _bytes_to_data_url(buff.getvalue(), 'image/jpeg')


def _result_data_url(image: Image.Image):
    """A finished look for the app: JPEG at 92 without chroma subsampling.

    A PNG of the same frame was 1-2 MB, five times the JPEG, and the phone
    waited for every byte of it over mobile data; at this quality fabric and
    print look the same.
    """
    buff = BytesIO()
    image.convert('RGB').save(buff, format='JPEG', quality=92, subsampling=0, optimize=True, icc_profile=image_color.SRGB_BYTES)
    return _bytes_to_data_url(buff.getvalue(), 'image/jpeg')


def _unlocked_output_url(original_content: bytes, frame: Image.Image):
    """After a rejected lock: the provider's own frame as our own JPEG, never a provider URL."""
    full = _working_image(original_content, max_side=None)
    image = frame.convert('RGB')
    if image.size != full.size:
        image = image.resize(full.size, Image.Resampling.LANCZOS)
    return _result_data_url(image)


def _source_framed(prepared, generated_image: Image.Image, ratio=tryon_frame.PROVIDER_RATIO):
    """A provider frame in the photo's coordinates (the padded canvas cropped away)."""
    original = prepared[0]
    padded, box = tryon_frame.pad(original, ratio)
    return tryon_frame.to_source_frame(generated_image, original.size, padded.size, box)


def _face_only_output_url(generated_image: Image.Image, prepared, ratio=tryon_frame.PROVIDER_RATIO, fit_allowance=None, keep_labels=()):
    """The editor's whole frame with the photo's own face, or None to fall back to the full lock."""
    try:
        framed = _source_framed(prepared, generated_image, ratio)
    except Exception as exc:
        print(f'Try-on face restore failed: {type(exc).__name__}', flush=True)
        return None
    return _face_restored_output_url(framed, prepared, fit_allowance, keep_labels)


class PoseCheck(NamedTuple):
    """How far an editor's frame moved the person against the photo's scene (face_guard.pose_drift).

    `drift` above 1 is past the full lock's limits; `registered` tells whether it was measured
    in the photo's registered scene or, the scene not being registrable, on the frame as it came.
    """
    drift: float
    registered: bool


def _pose_check(prepared, generated_image: Image.Image):
    """How far the editor moved or resized the person in the photo's scene, or None when unknown.

    The background is registered first, as the full lock does (face_guard.background_transform), and
    the editor's head is measured in the photo's scene: a frame moved or zoomed as a whole, room and
    person together, leaves the person where they stood and measures as unmoved. Without a scene to
    register (a plain wall, a scene redrawn too far) the head is measured on the frame as it came.
    The scene is registered only for a head that looks moved on the frame as it came: one that does
    not was not moved or resized by a whole-frame change either, and the SIFT pass costs a second or two.
    """
    try:
        original, faces, labels = prepared[0], prepared[2], prepared[3]
        framed = _source_framed(prepared, generated_image, fal_tryon.MIN_ASPECT).convert('RGB')
        if framed.size != original.size:
            framed = framed.resize(original.size, Image.Resampling.LANCZOS)
        found = face_guard.detect_faces(framed)
        if not found:
            x, y, w, h = faces[0].box
            found = face_guard.detect_faces(framed, region=(max(0, int(x - 1.5 * w)), max(0, int(y - h)),
                                                            min(original.width, int(x + 2.5 * w)), min(original.height, int(y + 2 * h))))
        try:
            head = face_guard.the_person(found, faces[0]).landmarks
        except face_guard.AlignmentError:
            # No face, or two at the head: nothing the user could recognise as their photo.
            return PoseCheck(float('inf'), False)
        drift = face_guard.pose_drift(faces[0], head, original.size)
        if drift <= fal_tryon.drift_limit():
            return PoseCheck(drift, False)
        try:
            matrix = face_guard.background_transform(original, framed, faces[0], labels)
        except face_guard.AlignmentError:
            matrix = None  # the scene itself zoomed or turned past the lock's limits: not registrable
        if matrix is None:
            return PoseCheck(drift, False)
        mapped = np.asarray(head, dtype=np.float64) @ matrix[:, :2].T + matrix[:, 2]
        return PoseCheck(face_guard.pose_drift(faces[0], mapped, original.size), True)
    except Exception as exc:
        # Unknown is not a reason to pay again: the look goes on as it came.
        print(f'Try-on pose check unavailable: {type(exc).__name__}', flush=True)
        return None


def _fit_body(framed, labels, generated_labels, allowed, face=None):
    """The frame narrowed to the photo's body width (body_fit), with its labels and the refit used (None when none)."""
    if allowed is None or generated_labels is None or not body_fit.enabled():
        return framed, generated_labels, None
    try:
        factor, zone = body_fit.measure(labels, generated_labels, allowed)
        if not zone:
            return framed, generated_labels, None
        # The head keeps its size, so the photo's face still fits it; the narrowing starts below the chin.
        chin, neck = (face.box[1] + face.box[3], face.box[3] * .6) if face is not None else (None, 0)
        narrowed, narrowed_labels = body_fit.narrow(framed, generated_labels, factor, zone, chin, neck)
        print(f'Try-on body fit: x{factor:.3f}', flush=True)
        return narrowed, narrowed_labels, (factor, zone, chin, neck)
    except Exception as exc:
        # The look is shown as the editor made it rather than lost.
        print(f'Try-on body fit failed: {type(exc).__name__}', flush=True)
        return framed, generated_labels, None


def _face_restored_output_url(frame: Image.Image, prepared, fit_allowance=None, keep_labels=()):
    """After a rejected lock: the generator's frame with the photo's own face, or None.

    The lock needs the whole scene in place; a general editor often returns the
    head slightly resized, so the face alone is carried over instead
    (face_guard.transplant_face). None when even the face does not fit.
    """
    try:
        original, _cutout, faces, labels = prepared
        framed = frame.convert('RGB').resize(original.size, Image.Resampling.LANCZOS)
        try:
            generated_labels = footwear_guard.parse(framed)
        except Exception as exc:
            print(f'Try-on head parsing unavailable: {type(exc).__name__}', flush=True)
            generated_labels = None
        # The editor draws the body wider than it is; it goes back to the photo's width first.
        framed, generated_labels, fit = _fit_body(framed, labels, generated_labels, fit_allowance, faces[0])
        # The photo's own hands, put through the same refit: the editor redraws them, a thumb sometimes twice.
        if hand_guard.enabled():
            try:
                framed = hand_guard.restore(original, framed, labels, generated_labels, fit)
            except Exception as exc:
                print(f'Try-on hands restore failed: {type(exc).__name__}', flush=True)
        try:
            restored = face_guard.transplant_face(original, framed, faces[0], labels, generated_labels, keep=keep_labels)
        except face_guard.AlignmentError as exc:
            if 'mismatch' not in str(exc):
                raise
            # A face a little off the photo's still beats the full lock, which
            # relights the whole frame; only a clearly turned head goes there.
            print(f'Try-on face restore relaxed: {exc}', flush=True)
            restored = face_guard.transplant_face(original, framed, faces[0], labels, generated_labels, relaxed=True, keep=keep_labels)
    except face_guard.AlignmentError as exc:
        print(f'Try-on face restore rejected: {exc}', flush=True)
        return None
    except Exception as exc:
        # Paid work is never lost to the restore: the caller shows the frame.
        print(f'Try-on face restore failed: {type(exc).__name__}', flush=True)
        return None
    return _result_data_url(restored)


def _stage_preview_url(prepared, generated_image: Image.Image, max_height: int = 1024):
    """A small provider frame in the photo's coordinates for the progress view.

    Nothing is locked here: the head and far background are the generator's
    own. The client labels it as intermediate; the final frame replaces it.
    """
    original = prepared[0]
    padded, box = tryon_frame.pad(original)
    framed = tryon_frame.to_source_frame(generated_image, original.size, padded.size, box)
    if framed.height > max_height:
        framed = framed.resize((max(1, round(framed.width * max_height / framed.height)), max_height), Image.Resampling.LANCZOS)
    buff = BytesIO()
    framed.convert('RGB').save(buff, format='JPEG', quality=82, optimize=True, icc_profile=image_color.SRGB_BYTES)
    return _bytes_to_data_url(buff.getvalue(), 'image/jpeg')


def _silhouette(image: Image.Image):
    """Cut the person out so the composite can tell body from background."""
    rgba, _ = _remove_background_rgba(None, image.convert("RGB"))
    return rgba


# The person photos read last, by their bytes: a user tries many looks on one photo,
# and reading it (clothes parsing above all) is half a second of CPU each time.
# An entry is the photo, its face and its parsing, about 10 MB for 2048x1152; it
# is kept AI_IDENTITY_CACHE_TTL_SECONDS and dropped with its account.
_IDENTITY_SOURCES = OrderedDict()  # sha256 -> [original, faces, labels, stored at, owners]
_IDENTITY_SOURCES_LOCK = threading.Lock()


def _identity_sources_size():
    return max(0, _env_int('AI_IDENTITY_CACHE_SIZE', 2))


def _identity_sources_ttl():
    return max(0., _env_float('AI_IDENTITY_CACHE_TTL_SECONDS', 600.))


def _identity_now():
    return time.monotonic()


def _identity_entry(key):
    """The kept entry for `key`, or None; expired entries go first. Call with the lock held."""
    oldest = _identity_now() - _identity_sources_ttl()
    for stale in [name for name, entry in _IDENTITY_SOURCES.items() if entry[3] < oldest]:
        del _IDENTITY_SOURCES[stale]
    entry = _IDENTITY_SOURCES.get(key)
    if entry is not None:
        _IDENTITY_SOURCES.move_to_end(key)
    return entry


def _identity_known(original_content: bytes):
    """True when this photo was read for an earlier look and is still kept."""
    key = hashlib.sha256(original_content).digest()
    with _IDENTITY_SOURCES_LOCK:
        return _identity_entry(key) is not None


def _forget_identity_sources(owner):
    """Drop every kept photo an account used (account deletion)."""
    with _IDENTITY_SOURCES_LOCK:
        for key in [key for key, entry in _IDENTITY_SOURCES.items() if owner in entry[4]]:
            del _IDENTITY_SOURCES[key]


def _prepare_identity_source(original_content: bytes, photo=None, faces_only=False, cached=False, owner=None):
    """The photo, its silhouette, its one face and its clothes parsing, for the face restore and the lock.

    `faces_only` reads the photo and checks its face, a tenth of a second,
    and returns that `photo` for a later call to finish from. `cached`: a
    photo read for an earlier look is taken from memory (_IDENTITY_SOURCES),
    on behalf of `owner`; every caller gets its own copies.
    """
    key = hashlib.sha256(original_content).digest() if cached else None
    known = None
    if key is not None:
        with _IDENTITY_SOURCES_LOCK:
            entry = _identity_entry(key)
            if entry is not None:
                if owner is not None:
                    entry[4].add(owner)
                # Copied inside the lock: an eviction meanwhile cannot hand out a shared object.
                known = (entry[0].copy(), list(entry[1]), entry[2] if faces_only else entry[2].copy())
    if known is not None:
        original, faces, labels = known
        if faces_only:
            return original, faces
        return original, garment_guard.silhouette(original, labels), faces, labels
    if photo is None:
        original = _working_image(original_content)
        faces = face_guard.detect_faces(original)
        if len(faces) != 1:
            print(f'Try-on source photo: {len(faces)} faces', flush=True)
            raise ValueError('Для защищённой примерки нужно фото одного человека с хорошо видимым лицом.')
        if faces_only:
            return original, faces
    else:
        original, faces = photo
    try:
        labels = footwear_guard.parse(original)
    except Exception as exc:
        raise ValueError('Не удалось подготовить защиту лица и обуви. Попробуй примерку позже.') from exc
    cutout = garment_guard.silhouette(original, labels)
    if tryon_composite.person_alpha(original.size, cutout) is None:
        raise ValueError('Не удалось отделить человека от фона. Выбери более чёткое фото.')
    if key is not None and _identity_sources_size():
        with _IDENTITY_SOURCES_LOCK:
            _IDENTITY_SOURCES[key] = [original.copy(), list(faces), labels.copy(), _identity_now(),
                                      {owner} if owner is not None else set()]
            _IDENTITY_SOURCES.move_to_end(key)
            while len(_IDENTITY_SOURCES) > _identity_sources_size():
                _IDENTITY_SOURCES.popitem(last=False)
    return original, cutout, faces, labels


async def _finish_identity(person_content, photo, owner=None):
    """The rest of _prepare_identity_source after its face check, in a CPU slot."""
    async with _cpu_stage():
        return await asyncio.to_thread(_prepare_identity_source, person_content, photo, False, True, owner)


_CPU_STAGES = None


def _cpu_stage():
    """A slot for a try-on's heavy photo work (parsing, the face restore or lock): AI_TRYON_CPU_STAGES at once.

    On this one-CPU box two such stages at once each took twice as long and
    together pushed it into swap; one after the other, the first look is done
    in half the time and the second no later. Waiting on fal takes no slot.
    """
    global _CPU_STAGES
    if _CPU_STAGES is None:
        _CPU_STAGES = asyncio.Semaphore(max(1, _env_int('AI_TRYON_CPU_STAGES', os.cpu_count() or 1)))
    return _CPU_STAGES


def _apply_identity_lock(original_content: bytes, generated_image: Image.Image, changed_slots, prepared=None):
    original, cutout, faces, source_labels = prepared or _prepare_identity_source(original_content)
    # The provider was sent the photo on its own canvas (tryon_frame.pad): a
    # result with that aspect is a plain resize and the photo a known crop of
    # it. Any other aspect is fitted uniformly, never stretched. Landmark
    # validation still rejects a zoomed, cropped or repositioned person.
    padded, box = tryon_frame.pad(original)
    framed = tryon_frame.to_source_frame(generated_image, original.size, padded.size, box)
    try:
        aligned, coverage = face_guard.align_to_source(
            original, framed, faces[0], source_labels=source_labels, return_coverage=True
        )
    except face_guard.AlignmentError as exc:
        print(f'Try-on alignment rejected: {exc}; source={original.size}; generated={generated_image.size}', flush=True)
        raise AlignmentRejected(ALIGNMENT_MESSAGE, framed) from exc
    generated_labels = footwear_guard.parse(aligned)
    hat = tryon_matte.keep_labels(changed_slots)
    try:
        aligned, scene_keep, generated_labels = tryon_matte.prepare(
            original, aligned, source_labels, generated_labels, faces, changed_slots, protect_head=False
        )
    except ValueError as exc:
        # The frame is in place but the lock cannot tell what the look changed (a garment or an
        # accessory it cannot find): the paid frame is still shown, as after a moved scene, not lost.
        print(f'Try-on lock matte refused: {exc}; slots={",".join(changed_slots)}', flush=True)
        raise AlignmentRejected(ALIGNMENT_MESSAGE, framed) from exc
    silhouette = garment_guard.silhouette(aligned, generated_labels)
    original_full = _working_image(original_content, max_side=None)
    if _env_bool('AI_TRYON_LOCK_HEAD_SEAM', True):
        # The head goes in along the seam the face restore uses (face_guard.transplant_face): the head
        # mask with fixed bounds pasted the photo's old collar under the chin and cut long hair off in
        # straight lines. The scenery outside the body stays the photo's, as before.
        try:
            covered = tryon_matte.require_coverage(coverage, scene_keep)
            layer, alpha = face_guard.transplant_face(original, aligned, faces[0], source_labels, generated_labels, keep=hat, exact=True)
            # Where the seam left the photo whole, its pixels come from the full-resolution photo, as before.
            whole = Image.fromarray(((alpha >= .999) * 255).astype(np.uint8))
            return tryon_composite.compose(original, layer, cutout, silhouette, changed_slots, [whole], original_full=original_full,
                                           garment_keep=covered, head_in_layer=True)
        except Exception as exc:
            # Whatever stops the seam (a head it cannot place, a missing face model, uncovered pixels only the
            # head mask keeps), the paid frame still gets the head mask below rather than an error.
            print(f'Try-on lock head seam unavailable: {type(exc).__name__}', flush=True)
    heads = [face_guard.protected_head_mask(face, original.size, source_labels, generated_labels, hat) for face in faces]
    garment_keep = Image.fromarray(np.maximum.reduce([np.asarray(scene_keep), *(np.asarray(head) for head in heads)]))
    try:
        garment_keep = tryon_matte.require_coverage(coverage, garment_keep)
    except ValueError as exc:
        print(f'Try-on lock coverage refused: {exc}', flush=True)
        raise AlignmentRejected(ALIGNMENT_MESSAGE, framed) from exc
    return tryon_composite.compose(original, aligned, cutout, silhouette, changed_slots, heads,
                                   original_full=original_full, garment_keep=garment_keep)


async def _face_locked_output_url(
    client: httpx.AsyncClient,
    original_content: bytes,
    output_url: str,
    changed_slots=(),
    prepared=None,
    debug_context=None,
    generated_image=None,
):
    # Never expose an unchecked provider image as the final result. PNG preserves
    # source pixels exactly; JPEG would modify the protected face and background.
    # A caller that already downloaded the frame passes it in to skip a second fetch.
    if generated_image is None:
        generated_image = await _load_image_from_url_or_data_url(client, output_url)
    if generated_image is None:
        raise ValueError('Не удалось проверить результат примерки. Попробуй ещё раз.')

    if debug_context is not None:
        await asyncio.to_thread(tryon_debug.capture, *debug_context, original_content, generated_image)

    final_image, status = await asyncio.to_thread(
        _apply_identity_lock, original_content, generated_image, changed_slots, prepared
    )
    print(f'Try-on composite: {status}; source={final_image.size}; generated={generated_image.size}', flush=True)
    if status != 'composed':
        if status == 'no-silhouette':
            raise ValueError('Не удалось отделить одежду от фона на результате примерки. Исходное фото сохранено.')
        raise ValueError('Не удалось совместить результат с исходным фото. Исходное фото сохранено.')
    return _result_data_url(final_image)


MAX_UPLOAD_BYTES = _env_int("AI_MAX_UPLOAD_BYTES", 15 * 1024 * 1024)
# Every use downsizes first (_working_image: 2048 px, try-on: the sides fal_tryon sends),
# and the app already sends at most 4096 px on the long side (4096x3072 = 12.6 MP).
# The user-facing "до 25 мегапикселей" texts stay as they are: the app translates them by key.
MAX_IMAGE_PIXELS = min(25_000_000, _env_int("AI_MAX_IMAGE_PIXELS", 25_000_000))
MAX_IMAGE_SIDE = 10000


def _check_image_size(image):
    if image.width * image.height > MAX_IMAGE_PIXELS or max(image.size) > MAX_IMAGE_SIDE:
        raise HTTPException(413, 'Фото слишком большое. Выбери изображение до 25 мегапикселей.')


def _working_image(content, max_side=2048):
    with Image.open(BytesIO(content)) as source:
        _check_image_size(source)
        if max_side:
            source.draft('RGB', (max_side, max_side))
        image = image_color.to_srgb(ImageOps.exif_transpose(source))
        if max_side:
            image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        return image.convert('RGB')


async def read_upload(upload: UploadFile | None, field: str):
    """Читает файл, отказывая слишком большому и не картинке.

    Ограничение нужно и на платных эндпоинтах, а не только в анализе: без него
    один запрос может занять память сервера, которой на этой машине и так мало.
    Тип проверяется по содержимому, а не по имени или заголовку — их клиент
    выбирает сам.
    """
    if upload is None:
        return None, None
    content = await upload.read(MAX_UPLOAD_BYTES + 1)
    if not content:
        raise HTTPException(422, f"Пустой файл в поле {field}.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"Файл в поле {field} больше {MAX_UPLOAD_BYTES // (1024 * 1024)} МБ.")
    try:
        probe = Image.open(BytesIO(content))
        _check_image_size(probe)
        probe.verify()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, f"Файл в поле {field} не похож на изображение.")
    return content, Image.MIME.get(probe.format, "image/jpeg")


def _analysis_image(content: bytes):
    """The photo as recognition reads it: upright, on white where it is transparent, at most AI_ANALYZE_MAX_SIDE,
    then once through JPEG q88 as before (the cut-out's pixels, and so the readings, stay exactly what they were)."""
    source = Image.open(BytesIO(content))
    if source.width * source.height > 25_000_000:
        raise ValueError("Фото слишком большое. Выбери изображение до 25 мегапикселей.")
    max_side = int(os.getenv("AI_ANALYZE_MAX_SIDE", "1280"))
    source = ImageOps.exif_transpose(source)
    if source.mode in ("RGBA", "LA", "PA") or "transparency" in source.info:
        source = source.convert("RGBA")
        original = Image.new("RGB", source.size, "white")
        original.paste(source, mask=source.getchannel("A"))
    else:
        original = source.convert("RGB")
    if max_side > 0 and max(original.size) > max_side:
        original.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    buff = BytesIO()
    original.save(buff, format="JPEG", quality=88, optimize=True)
    return original, Image.open(BytesIO(buff.getvalue())).convert("RGB")


def _now_ts():
    return time.time()


def _tryon_cache_ttl_seconds():
    return int(os.getenv("TRYON_LOOK_CACHE_TTL_SECONDS", "21600"))


def _tryon_cache_max_entries():
    return int(os.getenv("TRYON_LOOK_CACHE_MAX_ENTRIES", "200"))


def _prune_tryon_look_cache():
    ttl = _tryon_cache_ttl_seconds()
    now = _now_ts()
    stale_keys = []
    for key, value in _TRYON_LOOK_CACHE.items():
        if now - value.get("createdAt", 0) > ttl:
            stale_keys.append(key)
    for key in stale_keys:
        _TRYON_LOOK_CACHE.pop(key, None)

    max_entries = max(0, _tryon_cache_max_entries())
    max_bytes = max(0, _env_int('TRYON_LOOK_CACHE_MAX_BYTES', 64 * 1024 * 1024))
    total_bytes = sum(entry.get('sizeBytes', 0) for entry in _TRYON_LOOK_CACHE.values())
    oldest = sorted(_TRYON_LOOK_CACHE.items(), key=lambda item: item[1].get("createdAt", 0))
    for key, entry in oldest:
        if len(_TRYON_LOOK_CACHE) <= max_entries and total_bytes <= max_bytes:
            break
        total_bytes -= entry.get('sizeBytes', 0)
        _TRYON_LOOK_CACHE.pop(key, None)


def _reason_to_skip_top(outer_category: str, look_model_name: str):
    """Why a separate pass over the top layer would be wasted, or "" if it would not.

    Two torso passes in a row are rarely worth what they cost. Under a zipped
    puffer or a coat the top is not visible in any frame. And on models without
    "max" the second torso pass is simply unreliable: in a live run (tryon-v1.6,
    a hoodie plus a leather jacket) the outer step came back one brightness
    level out of 255 away from the frame before it — the jacket never appeared,
    while the credit was still spent. In both cases only the visible layer is
    generated.
    """
    if outer_category.strip() in COVERING_OUTERWEAR:
        return f"под «{outer_category.strip().lower()}» его не видно"
    if "max" not in look_model_name:
        return "в быстром режиме виден только верхний слой"
    return ""


# English nouns for the look prompt of a general editor, from the classifier.
_CATEGORY_NOUNS = {**{name: noun for (name, _section, _description), noun in zip(CATEGORIES, SHORT_NAMES)}, **tryon_policy.PROMPT_NOUNS}
# Inputs for fal: the model sees about 1 MP anyway, and a smaller request
# travels faster than the full frames.
FAL_PERSON_SIDE = 1344
FAL_GARMENT_SIDE = 1024
FAL_JPEG_QUALITY = 92


def _refusal_key(person_content, garments):
    """One look for jobs.was_refused: its photo and every garment in its place.

    The filter does not say what it refused, and it may be a garment (a swastika on one, 2026-12-29):
    the same photo in other clothes is another look, and the main editor is asked again.
    """
    digest = hashlib.sha256(hashlib.sha256(person_content).digest())
    for slot in sorted(garments):
        digest.update(slot.encode() + b'|' + hashlib.sha256(garments[slot][0]).digest())
    return digest.hexdigest()


async def _run_fal_look(client, model, person_content, garments, top_category, outer_category, tuck, seed, categories=None, options=None,
                        traits=None, before_submit=None, race=None, deadline=None):
    """One call for the whole look: the photo first, then each garment (`race`: fal_tryon.generate).

    `deadline`: seconds the editor may queue, and then run, when another one stands by (fal_tryon.fallback_seconds).

    `before_submit` is called once the request is ready to go, right before
    it is sent: local work started there runs while the editor works.
    """
    categories = dict(categories or {})
    slots = [slot for slot in fal_tryon.LOOK_ORDER if slot in garments]
    person_url = await asyncio.to_thread(_prepare_provider_frame, person_content, FAL_PERSON_SIDE, FAL_JPEG_QUALITY, fal_tryon.MIN_ASPECT)
    decoded = _data_url_to_bytes(person_url)
    frame_size = Image.open(BytesIO(decoded[0])).size if decoded else None
    garment_urls = [await asyncio.to_thread(_prepare_tryon_image_data_url, garments[slot][0], garments[slot][1],
                                            FAL_GARMENT_SIDE, FAL_JPEG_QUALITY) for slot in slots]
    if traits is None:
        traits = await _garment_traits(garments, {'top': top_category, 'outer': outer_category, **categories})
    if model.family == 'bria':
        prompt = tryon_policy.bria_instruction(slots, top_category, outer_category, tuck, (traits.get('outer') or {}).get('length'), options)
    else:
        prompt = tryon_policy.look_prompt(slots, top_category, outer_category, tuck, _CATEGORY_NOUNS, categories, options, traits)
    if before_submit is not None:
        before_submit()
    limits = {'race': race} if race else {}
    if deadline:
        limits.update(max_wait_seconds=deadline, max_queue_seconds=deadline)
    return await fal_tryon.generate(client, model, person_url, garment_urls, prompt, seed, frame_size=frame_size, **limits)


UPPER_SLOTS = ('top', 'top2', 'top3', 'top4', 'outer', 'outer2')


async def _garment_traits(garments, categories):
    """What each upper garment's own photo shows: sleeves, length, front opening, bulk (clothing_analysis).

    Read once per garment and cached; a garment that cannot be read is left to
    its category, and the reading never stands in the way of the try-on.
    """
    traits = {}
    for slot in garments:
        if slot not in UPPER_SLOTS:
            continue
        try:
            read = await asyncio.to_thread(read_garment, garments[slot][0], categories.get(slot, ''))
        except Exception:
            read = {}
        if read:
            traits[slot] = read
    if traits:
        print('Try-on garments: ' + '; '.join(f'{slot}:' + ','.join(f'{name}={value or "?"}' for name, value in read.items())
                                              for slot, read in traits.items()), flush=True)
    return traits


async def _run_fal_layers(client, model, base_url, garments, upper, categories, seed, frame_size=None, traits=None, options=None):
    """Second call of a layered look: the upper layers over the finished base look."""
    garment_urls = [await asyncio.to_thread(_prepare_tryon_image_data_url, garments[slot][0], garments[slot][1],
                                            FAL_GARMENT_SIDE, FAL_JPEG_QUALITY) for slot in upper]
    prompt = tryon_policy.layer_prompt(upper, categories, _CATEGORY_NOUNS, categories.get('top', ''), traits, options)
    return await fal_tryon.generate(client, model, base_url, garment_urls, prompt, seed, frame_size=frame_size)


async def _retry_if_drifted(client, model, retry_model, output_url, prepared, timings, run_retry):
    """The look once more on `retry_model` when `model` moved or resized the person; returns (url, frame, model shown).

    `_pose_check` measures the editor's head in the photo's registered scene against the full
    lock's limits: above `fal_tryon.drift_limit()` the person stands elsewhere or at another size,
    which the user sees as another pose even with their own face restored. A frame moved or zoomed
    as a whole is not retried. One retry at most, one request, within `fal_tryon.drift_retry_seconds()`
    and the service's daily `fal_tryon.drift_retries_per_day()`, at the service's cost: the user's
    budget took one look and stays at one. The retried frame is shown only when it drifted less;
    if it fails, is late or drifts as far or further, the first frame stays.
    """
    try:
        frame = await _load_image_from_url_or_data_url(client, output_url)
    except Exception as exc:
        print(f'Try-on frame unavailable: {type(exc).__name__}', flush=True)
        return output_url, None, model
    if frame is None:
        return output_url, None, model
    async with _cpu_stage():
        first = await asyncio.to_thread(_pose_check, prepared, frame)
    if first is None or first.drift <= fal_tryon.drift_limit():
        return output_url, frame, model
    if not await asyncio.to_thread(jobs.take_drift_retry, fal_tryon.drift_retries_per_day()):
        print(f'Try-on pose drift: model={model.key}; drift={first.drift:.2f}; registered={first.registered}; retry=none (daily cap)', flush=True)
        return output_url, frame, model
    started = time.monotonic()
    try:
        # Cancelled on time: the wait ends here and the queue slot is not held for it (fal may still finish and bill it).
        retried = await asyncio.wait_for(run_retry(), fal_tryon.drift_retry_seconds())
    except asyncio.TimeoutError:
        retried = {'error': 'retry deadline'}
    except Exception as exc:
        retried = {'error': type(exc).__name__}
    second, retried_frame = None, None
    if retried.get('outputUrl'):
        try:
            retried_frame = await _load_image_from_url_or_data_url(client, retried['outputUrl'])
        except Exception as exc:
            print(f'Try-on retry frame unavailable: {type(exc).__name__}', flush=True)
        if retried_frame is not None:
            async with _cpu_stage():
                second = await asyncio.to_thread(_pose_check, prepared, retried_frame)
    kept = second is not None and second.drift < first.drift
    timings['driftRetrySeconds'] = round(time.monotonic() - started, 2)
    print(f'Try-on pose drift: model={model.key}; drift={first.drift:.2f}; registered={first.registered}; retry={retry_model.key}; '
          f'retry_drift={"-" if second is None else f"{second.drift:.2f}"}; '
          f'seconds={timings["driftRetrySeconds"]}; usd={retried.get("costUsd")}; error={retried.get("error")}; '
          f'shown={"retry" if kept else "first"}', flush=True)
    if kept:
        return retried['outputUrl'], retried_frame, retry_model
    return output_url, frame, model


def _cache_key_for_tryon_look(
    person_content: bytes,
    top_content: bytes | None,
    bottom_content: bytes | None,
    shoes_content: bytes | None,
    outer_content: bytes | None,
    tuck_mode_normalized: str,
    look_model_name: str,
    base_prompt: str,
    quality_mode: str,
    categories: str = "",
    owner: str = ""
):
    hasher = hashlib.sha256()
    # One account's result is never served to another, even for identical photos.
    hasher.update(b'owner:' + owner.encode('utf-8') + b'\0')
    # Композит и раскладка по слоям поменялись — старые кадры под теми же
    # фотографиями больше не соответствуют тому, что сервер сделал бы сейчас.
    hasher.update(tryon_policy.CACHE_VERSION.encode('utf-8'))
    hasher.update(look_model_name.encode("utf-8"))
    hasher.update(base_prompt.encode("utf-8"))
    hasher.update(quality_mode.encode("utf-8"))
    hasher.update(tuck_mode_normalized.encode("utf-8"))
    hasher.update(categories.encode("utf-8"))
    for slot, content in [('person', person_content), ('top', top_content), ('bottom', bottom_content), ('shoes', shoes_content), ('outer', outer_content)]:
        hasher.update(slot.encode('ascii'))
        hasher.update(hashlib.sha256(content).digest() if content is not None else b'missing')
    return hasher.hexdigest()


def _get_cached_tryon_look(cache_key: str):
    _prune_tryon_look_cache()
    cached = _TRYON_LOOK_CACHE.get(cache_key)
    if not cached:
        return None
    return {**cached["result"], "cached": True}


def _set_cached_tryon_look(cache_key: str, result: dict):
    _TRYON_LOOK_CACHE[cache_key] = {
        "createdAt": _now_ts(),
        "sizeBytes": len(json.dumps(result).encode('utf-8')),
        "result": {**result, "cached": False}
    }
    _prune_tryon_look_cache()


def _object_bbox(rgba: Image.Image):
    alpha = np.array(rgba.split()[-1])
    ys, xs = np.where(alpha > 10)
    if len(xs) == 0 or len(ys) == 0:
        return None
    return xs.min(), ys.min(), xs.max(), ys.max()


_pose_detector = None
_selfie_detector = None


def _get_pose_detector():
    global _pose_detector
    if not POSE_AVAILABLE:
        return None
    if _pose_detector is None:
        _pose_detector = mp.solutions.pose.Pose(
            static_image_mode=True,
            model_complexity=1,
            enable_segmentation=False,
            min_detection_confidence=0.35
        )
    return _pose_detector


def _get_selfie_detector():
    global _selfie_detector
    if not POSE_AVAILABLE:
        return None
    if _selfie_detector is None:
        _selfie_detector = mp.solutions.selfie_segmentation.SelfieSegmentation(model_selection=1)
    return _selfie_detector


def _fallback_pose_from_bbox(rgba: Image.Image):
    bbox = _object_bbox(rgba)
    if not bbox:
        return None
    x0, y0, x1, y1 = bbox
    w = max(1, x1 - x0)
    h = max(1, y1 - y0)
    lx = (x0 + 0.32 * w) / rgba.width
    rx = (x0 + 0.68 * w) / rgba.width
    ly_shoulder = (y0 + 0.18 * h) / rgba.height
    ly_hip = (y0 + 0.52 * h) / rgba.height
    ly_ankle = min(0.98, (y0 + 0.96 * h) / rgba.height)
    return {
        "leftShoulder": {"x": lx, "y": ly_shoulder, "v": 0.45},
        "rightShoulder": {"x": rx, "y": ly_shoulder, "v": 0.45},
        "leftHip": {"x": (x0 + 0.38 * w) / rgba.width, "y": ly_hip, "v": 0.45},
        "rightHip": {"x": (x0 + 0.62 * w) / rgba.width, "y": ly_hip, "v": 0.45},
        "leftAnkle": {"x": (x0 + 0.42 * w) / rgba.width, "y": ly_ankle, "v": 0.45},
        "rightAnkle": {"x": (x0 + 0.58 * w) / rgba.width, "y": ly_ankle, "v": 0.45},
        "nose": {"x": (x0 + 0.5 * w) / rgba.width, "y": (y0 + 0.06 * h) / rgba.height, "v": 0.45}
    }


def _extract_pose_landmarks(image_rgb: Image.Image, person_rgba: Image.Image):
    if not POSE_AVAILABLE:
        return _fallback_pose_from_bbox(person_rgba)
    try:
        detector = _get_pose_detector()
        if detector is None:
            return _fallback_pose_from_bbox(person_rgba)
        result = detector.process(np.array(image_rgb.convert("RGB")))
        if not result.pose_landmarks:
            return _fallback_pose_from_bbox(person_rgba)
        lm = result.pose_landmarks.landmark
        idx = {
            "nose": 0,
            "leftShoulder": 11,
            "rightShoulder": 12,
            "leftHip": 23,
            "rightHip": 24,
            "leftAnkle": 27,
            "rightAnkle": 28
        }

        out = {}
        for key, i in idx.items():
            out[key] = {
                "x": float(lm[i].x),
                "y": float(lm[i].y),
                "v": float(getattr(lm[i], "visibility", 0.0))
            }
        return out
    except Exception:
        return _fallback_pose_from_bbox(person_rgba)


def _orientation_from_pose(pose):
    if not pose:
        return "unknown"
    ls = pose["leftShoulder"]
    rs = pose["rightShoulder"]
    nose = pose["nose"]
    shoulder_width = abs(rs["x"] - ls["x"])
    center = (ls["x"] + rs["x"]) / 2.0
    if shoulder_width < 0.1:
        return "left" if nose["x"] < center else "right"
    return "front"


def _torso_angle_deg(pose):
    if not pose:
        return 0.0
    ls = pose["leftShoulder"]
    rs = pose["rightShoulder"]
    dx = rs["x"] - ls["x"]
    dy = rs["y"] - ls["y"]
    if abs(dx) < 1e-6:
        return 0.0
    angle = math.degrees(math.atan2(dy, dx))
    return float(max(-20.0, min(20.0, angle)))


def _neutralize_person_appearance(original_rgb: Image.Image, person_rgba: Image.Image):
    mask = person_rgba.split()[-1]
    base = original_rgb.convert("RGB")
    toned = ImageOps.grayscale(base).convert("RGB")
    toned = ImageEnhance.Contrast(toned).enhance(0.85)
    toned = ImageEnhance.Brightness(toned).enhance(1.08)
    toned = toned.filter(ImageFilter.GaussianBlur(radius=1.4))

    # Build a softer canvas so original clothes texture interferes less with overlays.
    bg = Image.new("RGB", base.size, (246, 242, 234))
    person_soft = Image.composite(toned, bg, mask)
    return person_soft


def _segment_person_with_mediapipe(original_rgb: Image.Image):
    if not POSE_AVAILABLE:
        # No segmentation backend available: return full-opacity fallback.
        rgba = original_rgb.convert("RGBA")
        alpha = Image.new("L", original_rgb.size, 255)
        rgba.putalpha(alpha)
        return rgba

    detector = _get_selfie_detector()
    if detector is None:
        rgba = original_rgb.convert("RGBA")
        alpha = Image.new("L", original_rgb.size, 255)
        rgba.putalpha(alpha)
        return rgba
    result = detector.process(np.array(original_rgb.convert("RGB")))
    if result.segmentation_mask is None:
        rgba = original_rgb.convert("RGBA")
        alpha = Image.new("L", original_rgb.size, 255)
        rgba.putalpha(alpha)
        return rgba

    mask = np.clip(result.segmentation_mask * 255.0, 0, 255).astype(np.uint8)
    mask_img = Image.fromarray(mask, mode="L").filter(ImageFilter.GaussianBlur(radius=1.1))
    alpha = mask_img.point(lambda v: 255 if v > 36 else 0)
    rgba = original_rgb.convert("RGBA")
    rgba.putalpha(alpha)
    return rgba


def _rembg():
    """The u2net session (rembg), made on first use: one thread, as the box has one CPU.

    No memory arena and no memory pattern: with them ONNX Runtime keeps the peak of every run reserved,
    and the process held 920 MB after a few cut-outs instead of 430 MB (perf/ANALYZE_PERF.md) on a box with
    2 GB and swap, for about 5% more CPU per cut-out.
    """
    global _rembg_session
    with _REMBG_LOCK:
        if _rembg_session is None:
            import onnxruntime as ort
            from rembg.sessions.u2net import U2netSession
            options = ort.SessionOptions()
            options.intra_op_num_threads = 1
            options.inter_op_num_threads = 1
            options.enable_cpu_mem_arena = False
            options.enable_mem_pattern = False
            _rembg_session = U2netSession("u2net", options, providers=["CPUExecutionProvider"])
        return _rembg_session


def _remove_background_rgba(content: bytes | None, original_rgb: Image.Image):
    """The picture cut out by rembg (u2net) as RGBA, and None where its PNG bytes used to be.

    content: the encoded photo, read and turned upright here; None cuts out original_rgb itself, as it is,
    with no encoding and decoding on the way. Either way the mask is the one rembg.remove() makes (u2net
    reads a 320 px copy, its mask is scaled back up), without remove()'s PNG round trip, which cost more
    than a tenth of a second on a 1280 px photo.
    """
    if not REMBG_RUNTIME_AVAILABLE:
        return _segment_person_with_mediapipe(original_rgb), None
    try:
        image = original_rgb if content is None else ImageOps.exif_transpose(Image.open(BytesIO(content)))
        mask = _rembg().predict(image)[0]
        rgba = naive_cutout(image, mask)
        return (rgba if rgba.mode == "RGBA" else rgba.convert("RGBA")), None
    except Exception:
        return _segment_person_with_mediapipe(original_rgb), None


def _estimate_skin_tone(original_rgb: Image.Image, person_rgba: Image.Image, pose):
    arr = np.array(original_rgb.convert("RGB"))
    alpha = np.array(person_rgba.split()[-1])
    h, w = alpha.shape

    if pose and pose.get("nose"):
        nx = int(clamp(pose["nose"]["x"], 0, 1) * (w - 1))
        ny = int(clamp(pose["nose"]["y"], 0, 1) * (h - 1))
        x0, x1 = max(0, nx - 18), min(w, nx + 18)
        y0, y1 = max(0, ny - 16), min(h, ny + 16)
        patch = arr[y0:y1, x0:x1]
        patch_alpha = alpha[y0:y1, x0:x1]
        if patch.size and (patch_alpha > 20).any():
            sample = patch[patch_alpha > 20]
            rgb = sample.mean(axis=0)
            return tuple(int(v) for v in rgb)

    valid = arr[alpha > 20]
    if valid.size == 0:
        return (208, 178, 154)
    rgb = np.percentile(valid, 65, axis=0)
    return tuple(int(v) for v in rgb)


def _build_avatar_model(original_rgb: Image.Image, person_rgba: Image.Image, pose):
    alpha = person_rgba.split()[-1]
    rgb = original_rgb.convert("RGB")
    gray = ImageOps.autocontrast(ImageOps.grayscale(rgb), cutoff=2)
    smooth = gray.filter(ImageFilter.SMOOTH_MORE).filter(ImageFilter.GaussianBlur(radius=1.0))

    skin = _estimate_skin_tone(rgb, person_rgba, pose)
    light = tuple(min(255, int(v * 1.18 + 24)) for v in skin)
    dark = tuple(max(24, int(v * 0.48)) for v in skin)

    body = ImageOps.colorize(smooth, black=dark, white=light)
    body = ImageOps.posterize(body, bits=4)
    body = ImageEnhance.Color(body).enhance(0.75)
    body = ImageEnhance.Contrast(body).enhance(1.08)

    stylized = rgb.filter(ImageFilter.SMOOTH_MORE)
    stylized = ImageOps.posterize(stylized, bits=4)
    stylized = ImageEnhance.Color(stylized).enhance(0.9)

    # Keep head/hair closer to the real photo so avatar remains recognizable.
    head_mask = Image.new("L", rgb.size, 0)
    draw = ImageDraw.Draw(head_mask)
    bbox = _object_bbox(person_rgba)
    if bbox:
        x0, y0, x1, y1 = bbox
        bw = max(1, x1 - x0)
        bh = max(1, y1 - y0)
        cx = x0 + bw * 0.5
        cy = y0 + bh * 0.13
        rx = max(46, int(bw * 0.22))
        ry = max(56, int(bh * 0.14))
        if pose and pose.get("nose"):
            cx = clamp(pose["nose"]["x"], 0, 1) * rgb.width
            cy = clamp(pose["nose"]["y"], 0, 1) * rgb.height + ry * 0.16
        draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=235)
    head_mask = head_mask.filter(ImageFilter.GaussianBlur(radius=12))
    avatar = Image.composite(stylized, body, head_mask)

    edges = gray.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(radius=0.6))
    edge_alpha = edges.point(lambda v: 72 if v > 28 else 0)
    outline = Image.new("RGB", rgb.size, (72, 60, 48))
    avatar.paste(outline, mask=edge_alpha)

    # Return transparent avatar (background already removed by person alpha).
    avatar_rgba = avatar.convert("RGBA")
    avatar_rgba.putalpha(alpha)
    return avatar_rgba


class Credentials(BaseModel):
    login: str = Field(max_length=64)
    password: str = Field(max_length=1024)
    displayName: str = Field(default="", max_length=128)


@app.post("/auth/register")
def auth_register(body: Credentials, _: bool = Depends(access.require_app)):
    return accounts.register(body.login, body.password, body.displayName)


@app.post("/auth/login")
def auth_login(body: Credentials, _: bool = Depends(access.require_app), x_real_ip: str | None = Header(default=None)):
    # nginx sets X-Real-IP to the connecting address; a client's own value is overwritten there.
    return accounts.login_user(body.login, body.password, (x_real_ip or "").strip()[:64] or None)


@app.post("/auth/logout")
def auth_logout(_: bool = Depends(access.require_app), x_session_token: str | None = Header(default=None)):
    accounts.forget_session((x_session_token or "").strip() or None)
    return {"status": "ok"}


@app.post("/auth/delete-account")
async def auth_delete_account(login: str = Depends(access.require_account)):
    """Account deletion required by the app stores: the user, sessions, stored
    try-on results and usage rows are removed. Local data
    is cleared by the app."""
    await asyncio.to_thread(jobs.purge_owner, login)
    await asyncio.to_thread(closet.purge_owner, login)
    _forget_identity_sources(login)
    await asyncio.to_thread(feedback.purge_owner, login)
    await asyncio.to_thread(support.purge_owner, login)
    existed = await asyncio.to_thread(accounts.delete_account, login)
    return {"deleted": bool(existed), "login": login}


@app.get("/auth/me")
def auth_me(login: str = Depends(access.require_account)):
    """Приложение спрашивает это при запуске, чтобы понять, жива ли сессия."""
    return {**(accounts.profile(login) or {"login": login, "displayName": ""}),
            # In the daily budget's units (TRYON_FAL_UNITS per call).
            "spentToday": access.spent_today(login), "dailyQuota": access.daily_credits(),
            # What the account may still spend: a beta grant per period or the daily default (jobs.plan).
            "plan": jobs.plan(login)}


FLAT_PROMPT = ('Product photo of exactly this garment alone, neatly laid out flat and smoothed, front side up, the whole garment '
               'visible with its sleeves spread naturally, on a plain light grey background, soft even light. Keep exactly its colour, '
               'fabric texture, print, lettering, buttons, pockets, seams, proportions and length. Remove wrinkles, the hanger, any '
               'person, mannequin and background. Do not add, remove or change any detail of the garment.')


# The flat picture must show the very garment of the photo: the generator may change it (another
# collar, a whole outfit, a different piece). Its cut-out is compared with the photo's own, as the
# classifier sees both (SigLIP image vectors). On 58 real home photos and their Seedream flats the
# same garment scored 0.789-0.96 (mean 0.927), other garments 0.62 on average: at 0.70 no flat of
# the same garment is refused, a garment of another part of the body passes 4% of the time (and the
# zone check below catches those), one of the same kind 16%. A refusal wastes a paid flat, so the
# bar keeps a 0.09 margin under the lowest real pair rather than chasing look-alikes.
FLAT_MIN_SIMILARITY = _env_float('AI_FLAT_MIN_SIMILARITY', 0.70)
# 800 px is 2.5 px per point on the 320-point card; a full-colour PNG there is a third smaller than at
# 1000 px (median 476 KB against 657 KB on 40 real flats). A 256-colour PNG would be 88 KB but blotches
# smooth fabric at zoom, so the colours stay whole (FLAT_REPORT.md).
FLAT_MAX_SIDE = 800
FLAT_DIFFERENT = "Ровное фото вышло непохожим на вещь, оставили исходное."
FLAT_NO_CUTOUT = "Не удалось вырезать вещь на ровном фото, оставили исходное."
PHOTO_UNREADABLE = "Не удалось открыть фото. Выбери JPEG, PNG или WebP до 25 мегапикселей."
# /analyze waits this long for the models while a flat is being read (a few seconds each).
ANALYSIS_WAIT = _env_float('AI_ANALYSIS_WAIT', 20.0)
# A flat waits for the models at most this long, and never past FLAT_ANSWER_BY seconds since the request
# came, so the app (150 s) hears back; past it the flat goes back as it came, uncut and unchecked.
FLAT_MODEL_WAIT = _env_float('AI_FLAT_MODEL_WAIT', 60.0)
FLAT_ANSWER_BY = 115.0
_ONE_PIECE = {"Платье", "Сарафан", "Комбинезон"}
_CATEGORY_SECTION = {entry[0]: entry[1] for entry in CATEGORIES}
# What the flat and the photo answer together. The traits come along for the combined category, still
# read from the photo itself as a try-on reads them; the person check and the feedback id stay /analyze's.
_FLAT_ANALYSIS_FIELDS = ("category", "section", "categoryCandidates", "needsReview", "pattern", "season", "traits", "analysisSource")


def _colour_name(embedding, foreground: Image.Image):
    """colorName / colorConfidence (garment_colour.py), or nothing: the app then names the colour itself, as before."""
    try:
        return garment_colour.name_colour(embedding, foreground)
    except Exception as exc:
        print(f"Colour name unavailable: {type(exc).__name__}: {str(exc)[:120]}", flush=True)
        return {}


def _garment_zone(category):
    """Where a garment is worn: top, bottom or one-piece for clothes; its section for the rest."""
    if category in _ONE_PIECE:
        return "one-piece"
    section = _CATEGORY_SECTION.get(category)
    return "top" if section in ("Верх", "Верхняя одежда") else section


def _remember_photo_cut(content: bytes, original: Image.Image, foreground: Image.Image):
    key = hashlib.sha256(content).hexdigest()
    _PHOTO_CUTS[key] = (original, foreground)
    _PHOTO_CUTS.move_to_end(key)
    while len(_PHOTO_CUTS) > _PHOTO_CUTS_SIZE:
        _PHOTO_CUTS.popitem(last=False)


def _photo_cut(content: bytes):
    """The photo and the cut-out /analyze read it with: kept from /analyze, or made again the same way."""
    cached = _PHOTO_CUTS.get(hashlib.sha256(content).hexdigest())
    if cached:
        return cached
    original, decoded = _analysis_image(content)
    foreground, cover = _garment_foreground(decoded)
    if cover <= 0.02:
        foreground = original.convert("RGBA")
    _remember_photo_cut(content, original, foreground)
    return original, foreground


def _garment_foreground(image: Image.Image):
    """The garment cut out by rembg and how much of the frame it covers."""
    rgba, _ = _remove_background_rgba(None, image)
    if rgba.size != image.size:
        rgba = rgba.resize(image.size)
    return rgba, float((np.asarray(rgba.getchannel("A")) > 180).mean())


def _flat_jpeg(flat: Image.Image):
    """The flat as it came (the card shows it as a print): when it could not be cut out and checked."""
    image = flat.convert("RGB")
    image.thumbnail((1280, 1280))
    buffer = BytesIO()
    image.save(buffer, "JPEG", quality=90)
    return 'data:image/jpeg;base64,' + base64.b64encode(buffer.getvalue()).decode()


def _cropped_cutout(rgba: Image.Image, faint: int):
    """The cut-out cropped to the garment (alpha above `faint`) with a 4% margin: the picture before tidying."""
    box = rgba.getchannel("A").point(lambda value: 255 if value > faint else 0).getbbox()
    if not box:
        return rgba
    x0, y0, x1, y1 = box
    margin = max(8, round(max(x1 - x0, y1 - y0) * 0.04))
    return rgba.crop((max(0, x0 - margin), max(0, y0 - margin), min(rgba.width, x1 + margin), min(rgba.height, y1 + margin)))


def _app_cutout(rgba: Image.Image, category: str = "", max_side: int = 0, faint: int = 32):
    """(PNG data URL, cutoutMeta) of the cut-out the app shows: tidied (cutout_tidy: trimmed, halo eaten,
    stood upright), at most max_side. `rgba` itself is never changed: recognition, the flat's check and the
    try-on keep reading the untidied cut-out (_PHOTO_CUTS), exactly as before. When tidying gives up, the
    picture is cropped as it always was and its meta says tidied: false."""
    card, meta = cutout_tidy.tidy_cutout(rgba, category)
    if not meta.get("tidied"):
        card = _cropped_cutout(rgba, faint)
    if max_side and max(card.size) > max_side:
        card = card.copy()
        card.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    meta = {**meta, "w": card.width, "h": card.height}
    return _image_to_data_url(card, compress_level=CUTOUT_PNG_LEVEL), meta


def _flat_cutout_picture(flat_rgba: Image.Image, category: str = ""):
    """(PNG data URL, cutoutMeta): the flat's cut-out for the card, tidied, at most FLAT_MAX_SIDE.

    The flat is drawn upright by the editor, so with no category (the hint is often empty) it is only trimmed
    and its halo eaten; faint matting at the edge does not count as garment."""
    return _app_cutout(flat_rgba, category, FLAT_MAX_SIDE)


def _flat_card(content: bytes, flat: Image.Image, section_hint: str = ""):
    """The flat picture as a transparent cut-out for the card, and what it and the photo show together.

    Runs holding the models (_ANALYSIS_LOCK, taken by the caller). Refuses (HTTPException) a flat that
    cannot be cut out or does not show the photo's garment; the app then keeps the photo's own cut-out.
    The flat is paid for by then, so a failure of ours never loses it: it comes back without the
    analysis, and unchecked (logged as such).
    """
    flat = flat.convert("RGB")
    try:
        # Through JPEG q92 as before, so the flat's cut-out and readings stay exactly what they were.
        buffer = BytesIO()
        flat.save(buffer, "JPEG", quality=92)
        flat_rgba, flat_cover = _garment_foreground(Image.open(BytesIO(buffer.getvalue())).convert("RGB"))
    except Exception as exc:
        print(f"Garment flat UNCHECKED, sent uncut: the cut-out failed ({type(exc).__name__}: {str(exc)[:120]})", flush=True)
        return {"image": _flat_jpeg(flat), "checked": False}
    if not 0.02 < flat_cover < 0.98:
        print(f"Garment flat: no cut-out (cover {flat_cover:.3f})", flush=True)
        raise HTTPException(502, FLAT_NO_CUTOUT)
    try:
        picture, cutout_meta = _flat_cutout_picture(flat_rgba, section_hint)
    except Exception as exc:
        print(f"Garment flat UNCHECKED, sent uncut: the crop failed ({type(exc).__name__})", flush=True)
        return {"image": _flat_jpeg(flat), "checked": False}
    try:
        original, original_rgba = _photo_cut(content)
        result = get_classifier().predict(original, original_rgba, section_hint or None, extra=[(flat, flat_rgba)])
        photo_view, flat_view = result["views"][0], result["views"][1]
    except Exception as exc:
        # Refusing a paid flat for our own outage would be worse than showing it unchecked.
        print(f"Garment flat UNCHECKED, sent without analysis: recognition failed ({type(exc).__name__}: {str(exc)[:120]})", flush=True)
        return {"image": picture, "cutoutMeta": cutout_meta, "checked": False}
    if flat_view["similarity"] < FLAT_MIN_SIMILARITY or _garment_zone(photo_view["category"]) != _garment_zone(flat_view["category"]):
        print(f"Garment flat rejected: similarity {flat_view['similarity']:.3f}, {photo_view['category']} -> {flat_view['category']}", flush=True)
        raise HTTPException(422, FLAT_DIFFERENT)
    try:
        palette = extract_palette(flat_rgba, flat_rgba.getchannel("A"))
        # The flat shows the garment alone: its colour is the garment's even when the photo had a person in it.
        analysis = {field: result[field] for field in _FLAT_ANALYSIS_FIELDS if field in result}
        analysis.update({"dominantColor": palette[0] if palette else None, "palette": palette,
                         "warnings": [warning for warning in result.get("warnings", []) if not warning.startswith("На фото человек")],
                         # Named from the flat alone, its own image vector and cut-out: no cast, shadow or skin.
                         **_colour_name(flat_view.get("embedding"), flat_rgba)})
    except Exception as exc:
        print(f"Garment flat checked, sent without analysis: {type(exc).__name__}: {str(exc)[:120]}", flush=True)
        return {"image": picture, "cutoutMeta": cutout_meta, "checked": True}
    print(f"Garment flat: similarity {flat_view['similarity']:.3f}, {photo_view['category']} / {flat_view['category']} -> {result['category']}", flush=True)
    return {"image": picture, "cutoutMeta": cutout_meta, "analysis": analysis, "checked": True}


async def _take_models(timeout: float):
    """Takes the models' lock from async code: waiting holds no worker thread, as a blocking acquire would."""
    deadline = time.monotonic() + timeout
    while not _ANALYSIS_LOCK.acquire(blocking=False):
        if time.monotonic() >= deadline:
            return False
        await asyncio.sleep(0.1)
    return True


def _holding_models(work, *args):
    """Runs in a worker thread with the models' lock already taken, and gives it back when done."""
    try:
        return work(*args)
    finally:
        _ANALYSIS_LOCK.release()


def _publish_category(key: str, category):
    # /analyze runs in worker threads: the dict is changed under its own lock (reads in the event loop take one get).
    with _EARLY_CATEGORY_LOCK:
        _EARLY_CATEGORY[key] = (time.monotonic(), category)
        _EARLY_CATEGORY.move_to_end(key)
        while len(_EARLY_CATEGORY) > _EARLY_CATEGORY_SIZE:
            _EARLY_CATEGORY.popitem(last=False)


# How long a flat started alongside /analyze waits for its category: /analyze itself may wait ANALYSIS_WAIT
# for the models, then reads the photo in a few seconds.
FLAT_CATEGORY_WAIT = _env_float('AI_FLAT_CATEGORY_WAIT', ANALYSIS_WAIT + 25.0)
FLAT_SKIPPED = {"skipped": True, "checked": False}


async def _analysed_category(key: str, since: float, timeout: float, request: Request | None = None):
    """The category /analyze reads for this photo, waited for without holding a thread; (False, None) on timeout.

    A category read before `since` still counts (the same bytes read the same); a failure only from `since` on,
    so a photo analysed again after a busy or failed attempt is not skipped for that old attempt.
    A request the app has dropped (a new photo, the draft closed) stops waiting: (False, None), nothing is paid.
    """
    deadline = time.monotonic() + timeout
    while True:
        published = _EARLY_CATEGORY.get(key)
        if published and (published[1] is not None or published[0] >= since):
            return True, published[1]
        if time.monotonic() >= deadline or (request is not None and await request.is_disconnected()):
            return False, None
        await asyncio.sleep(0.1)


@app.post("/garment-flat")
async def garment_flat(file: UploadFile = File(...), section_hint: str = Form(""), device: str = Depends(access.require_account),
                       only_for: str = Form(""), request: Request = None):
    """A smoothed, laid-flat picture of a garment for its card in the wardrobe, cut out on transparency.

    Only for the card: the try-on keeps the item's own photo, so whatever the
    editor invents here never reaches a look. Seedream 5.0 Flash at 1K, about 15 s.
    "image" is a PNG cut-out of the flat (at most 800 px); "analysis" is the category,
    colour and pattern read from the flat and the photo together. A flat that does not
    show the photo's garment is refused (422), so the app keeps the photo's own cut-out.
    "checked" says whether the flat was compared with the photo at all: when our own recognition
    failed or stayed busy, the picture still comes (it is paid for) but unchecked, and the app
    must not put it on a card by itself. section_hint narrows the category as in /analyze.

    only_for: comma-separated sections. The app then sends the flat at the same time as /analyze of the
    very same photo bytes, instead of after it: the flat waits here for the category /analyze reads and is
    made (and paid for) only when that category is in one of these sections; otherwise, or when no
    analysis of the photo comes within FLAT_CATEGORY_WAIT, the answer is {"skipped": true} at no cost.
    """
    started = time.monotonic()
    # A cheap per-minute bound first, before the upload is read or anything waits: the daily one below counts made flats.
    access.throttle(device, 'garment-flat-request', _env_int('AI_FLAT_REQUESTS_PER_MINUTE', 20))
    sections = {entry[1] for entry in CATEGORIES}
    if section_hint and section_hint not in sections:
        raise HTTPException(422, "Неизвестная категория гардероба.")
    wanted = {part.strip() for part in only_for.split(",") if part.strip()}
    if wanted - sections:
        raise HTTPException(422, "Неизвестная категория гардероба.")
    if not fal_tryon.enabled():
        raise HTTPException(503, "Выравнивание фото сейчас недоступно.")
    content = await file.read(15 * 1024 * 1024 + 1)
    if not content or len(content) > 15 * 1024 * 1024:
        raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    if wanted:
        # Waits while /analyze works on the same photo, before any work of its own: nothing is prepared, generated
        # or counted until its category is known.
        known, category = await _analysed_category(hashlib.sha256(content + section_hint.encode()).hexdigest(), started,
                                                   FLAT_CATEGORY_WAIT, request)
        if not known or _CATEGORY_SECTION.get(category) not in wanted:
            print(f"Garment flat skipped: {'no analysis came' if not known else f'{category} is not in {sorted(wanted)}'}", flush=True)
            return FLAT_SKIPPED
    try:
        source = await asyncio.to_thread(_prepare_tryon_image_data_url, content, file.content_type or 'image/jpeg', FAL_GARMENT_SIDE, FAL_JPEG_QUALITY)
    except Exception:
        raise HTTPException(422, PHOTO_UNREADABLE)
    # Counted only for a flat that is made: a skipped one costs nothing.
    access.throttle(device, 'garment-flat', _env_int('AI_FLAT_PER_DAY', 40), 86400, "Лимит выравнивания фото на сегодня исчерпан. Он восстановится в течение суток.")
    model = fal_tryon.MODELS['seedream-5-flash']
    async with httpx.AsyncClient(timeout=120.0, trust_env=False) as client:
        # 1K: enough for a card, and 11-16 s instead of 18-25 s at the same price.
        # Polled every 0.25 s, not 1 s: the start and the end are seen ~0.4-0.75 s sooner (perf/ANALYZE_PERF.md).
        result = await fal_tryon._generate_one(client, model, source, [], FLAT_PROMPT, 1, poll_seconds=0.25,
                                               image_size={'width': 1024, 'height': 1024})
        if result.get('error') or not result.get('outputUrl'):
            print(f"Garment flat failed: {result.get('error')}", flush=True)
            raise HTTPException(502, fal_tryon.user_error(result))
        image = await _load_image_from_url_or_data_url(client, result['outputUrl'])
    if image is None:
        raise HTTPException(502, "Не удалось получить выровненное фото.")
    print(f"Garment flat: {result.get('runSeconds')} s, usd={model.flat_usd}", flush=True)
    wait = max(1.0, min(FLAT_MODEL_WAIT, FLAT_ANSWER_BY - (time.monotonic() - started)))
    if not await _take_models(wait):
        print(f"Garment flat UNCHECKED, sent uncut: the models stayed busy for {wait:.0f} s", flush=True)
        return {"image": _flat_jpeg(image), "checked": False}
    # Shielded: a request dropped meanwhile must not cancel the work before it starts, or the lock stays taken.
    return await asyncio.shield(asyncio.to_thread(_holding_models, _flat_card, content, image, section_hint))


# /garment-tidy: the picture is tidied at most this large (then sent at most FLAT_MAX_SIDE), so a big upload
# costs no more than an /analyze cut-out; a photo without transparency waits this long for the models to cut it.
TIDY_WORK_SIDE = 1280
TIDY_MODEL_WAIT = 1.0
TIDY_BUSY = "Сервер сейчас занят и не может вырезать вещь из фото без прозрачного фона. Карточка останется как есть."
TIDY_NO_CUTOUT = "Не удалось отделить вещь от фона на этом фото. Карточка останется как есть."


def _tidy_source(content: bytes):
    """The upload upright, in sRGB, at most TIDY_WORK_SIDE, and whether it is already a cut-out (has transparency)."""
    with Image.open(BytesIO(content)) as source:
        _check_image_size(source)
        image = image_color.to_srgb(ImageOps.exif_transpose(source))
    if image.mode != "RGBA":
        image = image.convert("RGBA") if "A" in image.getbands() else image.convert("RGB")
    image.thumbnail((TIDY_WORK_SIDE, TIDY_WORK_SIDE), Image.Resampling.LANCZOS)
    cut = image.mode == "RGBA" and image.getchannel("A").getextrema()[0] <= cutout_tidy.ALPHA_SEEN
    return image, cut


@app.post("/garment-tidy")
async def garment_tidy(file: UploadFile = File(...), category: str = Form(""), device: str = Depends(access.require_account)):
    """A garment's cut-out tidied for the board, so the app can tidy garments it already has (free, no fal).

    file: a PNG/WebP cut-out with transparency (or a JPEG photo, cut out here first when the models are free
    within TIDY_MODEL_WAIT, otherwise 422 so the app keeps its picture and does not ask again at once).
    category: a category or section name; only clothes (tops, bottoms, outerwear, dresses) are stood upright.
    Answer: {"image": PNG data URL at most FLAT_MAX_SIDE, "cutoutMeta": {w, h, fill, rotatedDeg, tidied}}.
    """
    access.throttle(device, 'garment-tidy', _env_int('AI_TIDY_PER_MINUTE', 30))
    content = await file.read(15 * 1024 * 1024 + 1)
    if not content or len(content) > 15 * 1024 * 1024:
        raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    try:
        image, cut = await asyncio.to_thread(_tidy_source, content)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, PHOTO_UNREADABLE)
    if not cut:
        if not await _take_models(TIDY_MODEL_WAIT):
            raise HTTPException(422, TIDY_BUSY)
        try:
            # Shielded: a request dropped meanwhile must not cancel the work before it starts, or the lock stays taken.
            image, cover = await asyncio.shield(asyncio.to_thread(_holding_models, _garment_foreground, image.convert("RGB")))
        except Exception as exc:
            print(f"Garment tidy: the cut-out failed ({type(exc).__name__}: {str(exc)[:120]})", flush=True)
            raise HTTPException(422, TIDY_NO_CUTOUT)
        if not 0.02 < cover < 0.98:
            raise HTTPException(422, TIDY_NO_CUTOUT)
    picture, meta = await asyncio.to_thread(_app_cutout, image, category.strip(), FLAT_MAX_SIDE)
    return {"image": picture, "cutoutMeta": meta}


@app.post("/garment-traits")
def garment_traits(file: UploadFile = File(...), category: str = Form(""), device: str = Depends(access.require_account)):
    """What a garment's photo shows (sleeves, length, front opening, bulk), for items added before /analyze returned it.

    The app reads each such item once and keeps the answer; the reading is the
    one a try-on makes (clothing_analysis.read_garment), so both agree.
    """
    access.throttle(device, 'garment-traits', _env_int('AI_TRAITS_PER_MINUTE', 30))
    if category and category not in {entry[0] for entry in CATEGORIES}:
        raise HTTPException(422, "Неизвестная категория вещи.")
    content = file.file.read(15 * 1024 * 1024 + 1)
    if not content or len(content) > 15 * 1024 * 1024:
        raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    return {"traits": read_garment(content, category)}


@app.post("/garment-profile")
def garment_profile(file: UploadFile = File(...), category: str = Form(""), device: str = Depends(access.require_account)):
    """A stylist's reading of a garment's photo (kind, colours, material, fit, formality, warmth, styles), once per item.

    The outfit ideas (/looks) read the wardrobe as these profiles.
    """
    access.throttle(device, 'garment-profile', _env_int('AI_PROFILE_PER_MINUTE', 30))
    if not fal_tryon.enabled():
        raise HTTPException(503, "Описание вещи сейчас недоступно.")
    content = file.file.read(15 * 1024 * 1024 + 1)
    if not content or len(content) > 15 * 1024 * 1024:
        raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    try:
        return {"profile": stylist.profile(content, category[:40])}
    except (UnidentifiedImageError, OSError):
        raise HTTPException(422, "Не удалось открыть фото.")
    except Exception as error:
        print(f"Garment profile failed: {type(error).__name__}: {str(error)[:160]}", flush=True)
        raise HTTPException(502, "Не удалось описать вещь.")


@app.post("/garment-style")
def garment_style(file: UploadFile = File(...), category: str = Form(""), section: str = Form(""), device: str = Depends(access.require_account)):
    """A garment's style vector (style_space): how it goes with other pieces, read from its card picture here, at no cost.

    The app keeps it with the item and sends it with the wardrobe; /looks orders looks by it.
    """
    access.throttle(device, 'garment-style', _env_int('AI_STYLE_PER_MINUTE', 60))
    content = file.file.read(15 * 1024 * 1024 + 1)
    if not content or len(content) > 15 * 1024 * 1024:
        raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    try:
        value = style_space.vector(content, category[:40], section[:40])
    except (UnidentifiedImageError, OSError):
        raise HTTPException(422, "Не удалось открыть фото.")
    if value is None:
        raise HTTPException(503, "Оценка сочетаемости сейчас недоступна.")
    return {"styleVec": value}


class CategoryFeedback(BaseModel):
    analysisId: str = Field(min_length=8, max_length=64, pattern=r'^[0-9a-f]+$')
    category: str = Field(max_length=40)


@app.post("/feedback/category")
def feedback_category(body: CategoryFeedback, device: str = Depends(access.require_account)):
    """The category an analysed photo was saved under: a training example for the category head (no photo is kept)."""
    access.throttle(device, 'feedback', _env_int('AI_FEEDBACK_PER_MINUTE', 60))
    if body.category not in {entry[0] for entry in CATEGORIES}:
        raise HTTPException(422, "Неизвестная категория вещи.")
    return {"kept": feedback.category_chosen(device, body.analysisId, body.category)}


class FeedbackPiece(BaseModel):
    category: str = Field('', max_length=40)
    section: str = Field('', max_length=40)
    styleVec: str | None = Field(None, max_length=200)


class LookFeedback(BaseModel):
    action: str = Field(pattern=r'^(favorite|tryon|dismiss)$')
    source: str = Field('rules', pattern=r'^(stylist|rules)$')
    event: str = Field('', max_length=40)
    style: str = Field('', max_length=40)
    temperature: float | None = None
    precipitation: str | None = Field(None, max_length=10)
    place: int = Field(0, ge=0, le=50)
    pieces: list[FeedbackPiece] = Field(max_length=12)


@app.post("/feedback/look")
def feedback_look(body: LookFeedback, device: str = Depends(access.require_account)):
    """An outfit idea saved, tried on or put aside: an example for the style space and the ideas' order."""
    access.throttle(device, 'feedback', _env_int('AI_FEEDBACK_PER_MINUTE', 60))
    feedback.look_action(device, body.action, body.model_dump(exclude={'action'}))
    return {"kept": True}


class LookItem(BaseModel):
    id: str = Field(max_length=64)
    section: str = Field('', max_length=40)
    category: str = Field('', max_length=40)
    name: str = Field('', max_length=120)
    color: str = Field('', max_length=40)
    profile: dict | None = None
    traits: dict | None = None
    styleVec: str | None = Field(None, max_length=200)


class LooksRequest(BaseModel):
    items: list[LookItem] = Field(max_length=400)
    style: str = Field('', max_length=40)
    event: str = Field('', max_length=40)
    gender: str = Field('', max_length=20)
    temperature: float | None = None
    precipitation: str | None = Field(None, max_length=10)
    anchorId: str | None = Field(None, max_length=64)
    avoid: list[str] = Field(default_factory=list, max_length=40)
    language: str = Field('ru', max_length=8)
    count: int = Field(4, ge=1, le=6)


@app.post("/looks")
def looks(body: LooksRequest, device: str = Depends(access.require_account)):
    """Outfit ideas for this wardrobe and situation, put together by the stylist model and checked by rules.

    The app falls back to its own rule-based ideas when this fails, and fills
    the rest of the list with them when fewer looks come back.
    """
    access.throttle(device, 'looks', _env_int('AI_LOOKS_PER_MINUTE', 12))
    if not fal_tryon.enabled():
        raise HTTPException(503, "Подбор образов сейчас недоступен.")
    items = [item.model_dump() for item in body.items]
    context = body.model_dump(exclude={'items', 'count'})
    if context['temperature'] is not None:
        context['temperature'] = round(context['temperature'])
    started = time.time()
    try:
        result = stylist.compose(items, context, body.count)
    except Exception as error:
        print(f"Looks failed: {type(error).__name__}: {str(error)[:160]}", flush=True)
        raise HTTPException(502, "Не удалось подобрать образы.")
    print(f"Looks: {len(result)} of {body.count} in {time.time() - started:.1f} s, {len(items)} items", flush=True)
    return {"looks": result}


@app.post("/analyze")
def analyze(file: UploadFile = File(...), section_hint: str = Form(""), device: str = Depends(access.require_account)):
    content = file.file.read(15 * 1024 * 1024 + 1)
    try:
        access.throttle(device, 'analyze', _env_int('AI_ANALYZE_PER_MINUTE', 20))
        if section_hint and section_hint not in {entry[1] for entry in CATEGORIES}:
            raise HTTPException(422, "Неизвестная категория гардероба.")
        if not content or len(content) > 15 * 1024 * 1024:
            raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    except HTTPException:
        # A flat sent alongside this request (only_for) stops waiting for it at once, unpaid.
        _publish_category(hashlib.sha256(content + section_hint.encode()).hexdigest(), None)
        raise
    # A flat card picture may hold the models for a few seconds: wait for it rather than turn the person away.
    if not _ANALYSIS_LOCK.acquire(timeout=ANALYSIS_WAIT):
        # A flat sent alongside this request is not made either: the app shows the error and is asked again.
        _publish_category(hashlib.sha256(content + section_hint.encode()).hexdigest(), None)
        raise HTTPException(503, "Анализ занят. Повтори через несколько секунд.")
    try:
        key = hashlib.sha256(content + section_hint.encode()).hexdigest()
        if key in _ANALYSIS_CACHE:
            # Read again, so its flat picture follows: its cut-out is the one to keep.
            photo_key = hashlib.sha256(content).hexdigest()
            if photo_key in _PHOTO_CUTS:
                _PHOTO_CUTS.move_to_end(photo_key)
            _publish_category(key, _ANALYSIS_CACHE[key].get("category"))
            return _ANALYSIS_CACHE[key]
        try:
            original, decoded = _analysis_image(content)
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
            _publish_category(key, None)
            raise HTTPException(422, "Не удалось открыть фото. Выбери JPEG, PNG или WebP до 25 мегапикселей.")
        foreground, _ = _remove_background_rgba(None, decoded)
        alpha = foreground.getchannel("A")
        coverage = float((np.asarray(alpha) > 180).mean())
        background_removed = 0.02 < coverage < 0.98
        if coverage <= 0.02:
            foreground = original.convert("RGBA")
            alpha = foreground.getchannel("A")
        _remember_photo_cut(content, original, foreground)
        embedding = None
        try:
            result = get_classifier().predict(original, foreground, section_hint or None)
            embedding = result.pop("embedding", None)
            if embedding is not None:
                # Kept until the item is saved (/feedback/category); never part of the answer.
                result["analysisId"] = key[:24]
                feedback.remember_analysis(key[:24], embedding, result.get("category"), result.get("needsReview"))
        except Exception as exc:
            print(f"Clothing classifier unavailable: {type(exc).__name__}")
            result = {"category": None, "section": section_hint or None, "season": None, "pattern": None,
                      "categoryCandidates": [], "needsReview": True, "analysisSource": "unavailable",
                      "warnings": ["Распознавание сейчас недоступно. Выбери тип вещи вручную или повтори анализ."]}
        # A flat started alongside this request may go on now; the rest below is colours and the picture.
        _publish_category(key, result.get("category"))
        palette = extract_palette(foreground, alpha)
        result.update(_colour_name(embedding, foreground))
        if not background_removed:
            result["warnings"].append("Фон не удалось надёжно отделить. Цвет может включать фон фотографии.")
            result["needsReview"] = True
        cutout, cutout_meta = "", None
        if background_removed:
            # Only the picture sent to the app is tidied; the foreground kept above for the flat stays as it was.
            cutout, cutout_meta = _app_cutout(foreground, result.get("category") or result.get("section") or section_hint, faint=0)
        result.update({"dominantColor": palette[0] if palette and not result.get('wornByPerson') else None, "palette": palette,
                       "bgRemovedBase64": cutout, "cutoutMeta": cutout_meta, "backgroundRemoved": background_removed})
        if result['analysisSource'] != 'unavailable':
            _ANALYSIS_CACHE[key] = result
        while len(_ANALYSIS_CACHE) > 12:
            _ANALYSIS_CACHE.pop(next(iter(_ANALYSIS_CACHE)))
        return result
    finally:
        _ANALYSIS_LOCK.release()


class ClosetRecord(BaseModel):
    data: dict


# The wardrobe on the server (closet.py): every call is bound to the session's
# own account, so one person can never read or change another one's things.
@app.get("/closet")
def closet_snapshot(since: float = 0, device: str = Depends(access.require_account)):
    access.throttle(device, 'closet-read', _env_int('AI_CLOSET_READS_PER_MINUTE', 30))
    closet.collect(device)
    return closet.snapshot(device, since)


@app.put("/closet/items/{item_id}")
def closet_put_item(item_id: str, record: ClosetRecord, device: str = Depends(access.require_account)):
    access.throttle(device, 'closet-write', _env_int('AI_CLOSET_WRITES_PER_MINUTE', 300))
    return {"updated": closet.put_item(device, item_id, record.data)}


@app.delete("/closet/items/{item_id}")
def closet_delete_item(item_id: str, device: str = Depends(access.require_account)):
    access.throttle(device, 'closet-write', _env_int('AI_CLOSET_WRITES_PER_MINUTE', 300))
    return {"updated": closet.delete_item(device, item_id)}


@app.put("/closet/profile")
def closet_put_profile(record: ClosetRecord, device: str = Depends(access.require_account)):
    access.throttle(device, 'closet-write', _env_int('AI_CLOSET_WRITES_PER_MINUTE', 300))
    return {"updated": closet.put_profile(device, record.data)}


@app.post("/closet/blobs")
def closet_put_blob(file: UploadFile = File(...), device: str = Depends(access.require_account)):
    access.throttle(device, 'closet-upload', _env_int('AI_CLOSET_UPLOADS_PER_MINUTE', 120))
    return {"id": closet.put_blob(device, file.file.read(closet.MAX_UPLOAD_BYTES + 1))}


@app.get("/closet/blobs/{blob_id}")
def closet_get_blob(blob_id: str, device: str = Depends(access.require_account)):
    access.throttle(device, 'closet-download', _env_int('AI_CLOSET_DOWNLOADS_PER_MINUTE', 600))
    data, mime = closet.get_blob(device, blob_id)
    # A person's photo is never kept by a shared cache on the way.
    return Response(data, media_type=mime, headers={"Cache-Control": "private, no-store"})


@app.post("/tryon-photo-check")
def tryon_photo_check(file: UploadFile = File(...), device: str = Depends(access.require_account)):
    """Advice on the try-on photo before any paid generation (photo_check); nothing is kept."""
    access.throttle(device, 'photo-check', _env_int('AI_PHOTO_CHECK_PER_MINUTE', 10))
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if not content or len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Нужно фото размером не больше 15 МБ.")
    try:
        found = _photo_issues(content)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Не удалось открыть фото. Выбери JPEG, PNG или WebP до 25 мегапикселей.")
    # `blocking`: the issues a try-on of this photo is refused for (photo_check.BLOCKING).
    return {"issues": found, "blocking": photo_check.blocking(found)}


def _photo_issues(content):
    """photo_check.issues of these bytes, remembered by their hash for the try-on start."""
    key = hashlib.sha256(content).hexdigest()
    found = photo_check.recall(key)
    if found is None:
        found = photo_check.issues(_working_image(content, max_side=photo_check.MAX_SIDE))
        photo_check.remember(key, found)
    return found


async def _blocking_photo_problems(content):
    """The blocking issues of the try-on photo; none when it cannot be checked (the try-on then goes on)."""
    if not _env_bool('AI_TRYON_PHOTO_GATE', True):
        return []
    try:
        found = await asyncio.to_thread(_photo_issues, content)
    except Exception as exc:
        print(f'Try-on photo gate unavailable: {type(exc).__name__}', flush=True)
        return []
    return photo_check.blocking(found)


@app.post("/support")
async def support_send(request: Request, background: BackgroundTasks, device: str | None = Depends(access.app_session),
                       x_real_ip: str | None = Header(default=None)):
    """«Написать в поддержку»: text, up to four screenshots and where the person was (support.py).

    Multipart fields: text, screen, appVersion, platform, language, kind (optional:
    `more_tryons` = «Запросить ещё примерки», `password_reset` = «Забыл пароль?»); the pictures
    as file parts (`images`, repeated; any file part counts). Stored first, then
    forwarded to Telegram after the answer.

    Signed out, only «Забыл пароль?» is taken (kind=password_reset with the `login` it is about, no pictures): nothing
    is reset here, the owner runs manage.py password after checking who asks. The answer is the same whether the
    login exists or not.
    """
    form = await request.form()
    if device is None:
        try:
            return await _password_reset_request(form, background, (x_real_ip or '').strip()[:64])
        finally:
            await form.close()
    try:
        field = lambda name: form.get(name) if isinstance(form.get(name), str) else ''
        uploads = [value for _, value in form.multi_items() if isinstance(value, StarletteUploadFile)]
        if len(uploads) > support.MAX_IMAGES:
            raise HTTPException(422, f'Можно прикрепить не больше {support.MAX_IMAGES} скриншотов.')
        images = []
        for upload in uploads:
            content = await upload.read(support.MAX_IMAGE_BYTES + 1)
            if len(content) > support.MAX_IMAGE_BYTES:
                raise HTTPException(413, 'Каждый скриншот — не больше 5 МБ.')
            images.append(content)
    finally:
        await form.close()
    record = await asyncio.to_thread(support.submit, device, field('text'), field('screen'), field('appVersion'),
                                     field('platform'), field('language'), images, None, field('kind'))
    background.add_task(support.forward, record['id'])
    return {'id': record['id'], 'createdAt': support.iso(record['created_at'])}


async def _password_reset_request(form, background: BackgroundTasks, address: str):
    field = lambda name: form.get(name) if isinstance(form.get(name), str) else ''
    if field('kind').strip() != 'password_reset':
        raise HTTPException(401, "Нужно войти в аккаунт.")
    if any(isinstance(value, StarletteUploadFile) for _, value in form.multi_items()):
        raise HTTPException(422, 'Сюда скриншоты не нужны: только логин.')
    login = accounts.normalise_login(field('login'))
    if not accounts.LOGIN_PATTERN.match(login):
        raise HTTPException(422, 'Логин: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание.')
    busy = 'Запрос уже у нас. Мы ответим, как только сменим пароль.'
    access.throttle(f'address:{address or "?"}', 'password_reset', support.RESET_PER_ADDRESS_PER_HOUR, 3600, busy)
    access.throttle(f'login:{login}', 'password_reset', support.RESET_PER_LOGIN_PER_HOUR, 3600, busy)
    line = support.PASSWORD_RESET_LINE.format(login=login)
    extra = ' '.join(field('text').split())[:300]
    # The first line always names the login, whatever the app sent with it (how to reach the person, say).
    text = extra if extra.startswith(line) else (f'{line}\n{extra}' if extra else line)
    record = await asyncio.to_thread(support.submit, login, text, 'auth', field('appVersion'), field('platform'),
                                     field('language'), [], None, 'password_reset')
    background.add_task(support.forward, record['id'])
    return {'id': record['id'], 'createdAt': support.iso(record['created_at'])}


@app.get("/support/mine")
def support_mine(device: str = Depends(access.require_account)):
    """The person's own messages, newest first, for «Отправлено» under the form."""
    return {'messages': support.mine(device)}


@app.post("/tryon-model")
async def tryon_model(file: UploadFile = File(...), device: str = Depends(access.require_account)):
    content = await file.read()
    original = Image.open(BytesIO(content)).convert("RGB")

    person_rgba, _person_bytes = _remove_background_rgba(content, original)
    person_mask = person_rgba.split()[-1]

    pose = _extract_pose_landmarks(original, person_rgba)
    neutral = _neutralize_person_appearance(original, person_rgba)
    orientation = _orientation_from_pose(pose)
    torso_angle = _torso_angle_deg(pose)

    mask_data_url = _image_to_data_url(person_mask.convert("L"))
    neutral_data_url = _image_to_data_url(neutral, "PNG")

    return {
        "neutralModelBase64": neutral_data_url,
        "personMaskBase64": mask_data_url,
        "pose": pose,
        "orientation": orientation,
        "torsoAngleDeg": torso_angle,
        "sourceWidth": original.width,
        "sourceHeight": original.height
    }


@app.post("/tryon-avatar")
async def tryon_avatar(file: UploadFile = File(...), device: str = Depends(access.require_account)):
    content = await file.read()
    original = Image.open(BytesIO(content)).convert("RGB")

    person_rgba, _person_bytes = _remove_background_rgba(content, original)
    person_mask = person_rgba.split()[-1]

    pose = _extract_pose_landmarks(original, person_rgba)
    avatar = _build_avatar_model(original, person_rgba, pose)
    orientation = _orientation_from_pose(pose)
    torso_angle = _torso_angle_deg(pose)

    return {
        "avatarModelBase64": _image_to_data_url(avatar, "PNG"),
        "personMaskBase64": _image_to_data_url(person_mask.convert("L")),
        "pose": pose,
        "orientation": orientation,
        "torsoAngleDeg": torso_angle,
        "sourceWidth": original.width,
        "sourceHeight": original.height
    }


@app.post("/tryon-generate")
async def tryon_generate(person_file: UploadFile = File(...), garment_file: UploadFile = File(...),
                         device: str = Depends(access.require_account)):
    raise HTTPException(410, 'Этот способ примерки устарел. Обнови приложение.')


@app.get('/tryon-jobs/{request_id}')
async def tryon_job(request_id: str, device: str = Depends(access.require_account)):
    job = await asyncio.to_thread(jobs.get, device, request_id)
    if job is None:
        raise HTTPException(404, 'Примерка не найдена.')
    return job['result'] or {'status': 'processing', 'jobId': request_id}


@app.post("/tryon-generate-look")
async def tryon_generate_look(
    person_file: UploadFile = File(...),
    top_file: UploadFile | None = File(None),
    bottom_file: UploadFile | None = File(None),
    shoes_file: UploadFile | None = File(None),
    outer_file: UploadFile | None = File(None),
    # Further layers worn over the first top or the first outerwear.
    top2_file: UploadFile | None = File(None),
    outer2_file: UploadFile | None = File(None),
    top3_file: UploadFile | None = File(None),
    top4_file: UploadFile | None = File(None),
    # Tights, worn under the skirt or dress and inside the shoes.
    legwear_file: UploadFile | None = File(None),
    # Accessories, one of each: a hat, a scarf, gloves, a bag (or backpack).
    hat_file: UploadFile | None = File(None),
    scarf_file: UploadFile | None = File(None),
    gloves_file: UploadFile | None = File(None),
    bag_file: UploadFile | None = File(None),
    bag_category: str = Form(""),
    tuck_mode: str = Form("auto"),
    compare_mode: str = Form("false"),
    quality_mode: str = Form("quality"),
    top_category: str = Form(""),
    outer_category: str = Form(""),
    top2_category: str = Form(""),
    outer2_category: str = Form(""),
    top3_category: str = Form(""),
    top4_category: str = Form(""),
    # Per garment, keyed by the upload field's slot: {"top": {"tuck": "tucked"}, "outer": {"fasten": "closed"}}.
    garment_options: str = Form(""),
    request_id: str = Form(""),
    async_mode: str = Form("false"),
    fresh: str = Form("false"),
    device: str = Depends(access.require_account)
):
    try:
        if not fal_tryon.enabled():
            print('Try-on unavailable: FAL_KEY is not set or is not ASCII', flush=True)
            return {"error": fal_tryon.UNAVAILABLE_ERROR}
        # A draft unless the app asks for the final. The app names them 'fast'/'quality'.
        profile_name = tryon_policy.normalize_quality(quality_mode)
        base_prompt = tryon_policy.IDENTITY
        quality_mode_normalized = 'fast' if profile_name == 'draft' else 'quality'
        tuck_mode_normalized = (tuck_mode or "auto").strip().lower()
        if tuck_mode_normalized not in ("auto", "tucked", "untucked"):
            tuck_mode_normalized = "auto"

        person_content, person_mime = await read_upload(person_file, "person_file")
        top_content, top_mime = await read_upload(top_file, "top_file")
        bottom_content, bottom_mime = await read_upload(bottom_file, "bottom_file")
        shoes_content, shoes_mime = await read_upload(shoes_file, "shoes_file")
        outer_content, outer_mime = await read_upload(outer_file, "outer_file")
        # Optional layers, as the request_id below: a direct call gets Form/File defaults.
        # Over HTTP the value is Starlette's UploadFile, not FastAPI's subclass.
        top2_content, top2_mime = await read_upload(top2_file if isinstance(top2_file, StarletteUploadFile) else None, "top2_file")
        outer2_content, outer2_mime = await read_upload(outer2_file if isinstance(outer2_file, StarletteUploadFile) else None, "outer2_file")
        top3_content, top3_mime = await read_upload(top3_file if isinstance(top3_file, StarletteUploadFile) else None, "top3_file")
        top4_content, top4_mime = await read_upload(top4_file if isinstance(top4_file, StarletteUploadFile) else None, "top4_file")
        legwear_content, legwear_mime = await read_upload(legwear_file if isinstance(legwear_file, StarletteUploadFile) else None, "legwear_file")
        accessories = {}
        for slot, upload in (('hat', hat_file), ('scarf', scarf_file), ('gloves', gloves_file), ('bag', bag_file)):
            content, mime = await read_upload(upload if isinstance(upload, StarletteUploadFile) else None, f"{slot}_file")
            if content:
                accessories[slot] = (content, mime)
        bag_category = bag_category if isinstance(bag_category, str) else ''
        top2_category = top2_category if isinstance(top2_category, str) else ''
        outer2_category = outer2_category if isinstance(outer2_category, str) else ''
        top3_category = top3_category if isinstance(top3_category, str) else ''
        top4_category = top4_category if isinstance(top4_category, str) else ''
        garment_options = garment_options if isinstance(garment_options, str) else ''
        try:
            requested = json.loads(garment_options) if garment_options.strip() else {}
        except ValueError:
            requested = {}
        requested = requested if isinstance(requested, dict) else {}
        option_of = lambda slot: requested[slot] if isinstance(requested.get(slot), dict) else {}
        # Layers go on in their natural order, whatever order they were picked
        # in: a T-shirt picked after a long-sleeve still goes under it. The
        # user's tuck and fasten choices travel with their garment.
        (top_content, top_mime, top_category, top_options), (top2_content, top2_mime, top2_category, top2_options), \
            (top3_content, top3_mime, top3_category, top3_options), (top4_content, top4_mime, top4_category, top4_options) = tryon_policy.natural_layers(
                [(top_content, top_mime, top_category, option_of('top')), (top2_content, top2_mime, top2_category, option_of('top2')),
                 (top3_content, top3_mime, top3_category, option_of('top3')), (top4_content, top4_mime, top4_category, option_of('top4'))],
                tryon_policy.TOP_LAYER_ORDER)
        (outer_content, outer_mime, outer_category, outer_options), (outer2_content, outer2_mime, outer2_category, outer2_options) = \
            tryon_policy.natural_layers([(outer_content, outer_mime, outer_category, option_of('outer')),
                                         (outer2_content, outer2_mime, outer2_category, option_of('outer2'))], tryon_policy.OUTER_LAYER_ORDER)
        # A zip hoodie can be worn open, a pullover cannot: whether each garment opens at the front is read from its photo.
        openings = {}
        for slot, content, category in (('top', top_content, top_category), ('top2', top2_content, top2_category),
                                        ('top3', top3_content, top3_category), ('top4', top4_content, top4_category),
                                        ('outer', outer_content, outer_category), ('outer2', outer2_content, outer2_category)):
            if content:
                try:
                    openings[slot] = (await asyncio.to_thread(read_garment, content, category.strip())).get('opening')
                except Exception:
                    openings[slot] = None  # unread: its category decides, and the try-on goes on
        slot_options = tryon_policy.garment_options(
            {'top': top_options, 'top2': top2_options, 'top3': top3_options, 'top4': top4_options, 'outer': outer_options, 'outer2': outer2_options},
            {'top': top_category.strip(), 'top2': top2_category.strip(), 'top3': top3_category.strip(), 'top4': top4_category.strip(),
             'outer': outer_category.strip(), 'outer2': outer2_category.strip()}, openings)
        if not bottom_content:
            # Tucking needs trousers or a skirt to tuck into.
            slot_options = {slot: {key: value for key, value in option.items() if key != 'tuck'} for slot, option in slot_options.items()}
            slot_options = {slot: option for slot, option in slot_options.items() if option}
        if slot_options.get('top', {}).get('tuck'):
            tuck_mode_normalized = slot_options['top']['tuck']
        upper_count = sum(1 for content in (top_content, top2_content, top3_content, top4_content, outer_content, outer2_content) if content)
        layered = bool(top2_content or outer2_content or top3_content or top4_content)


        if not any((top_content, bottom_content, shoes_content, outer_content, top2_content, outer2_content, top3_content, top4_content, legwear_content)) and not accessories:
            return {"error": "Выбери хотя бы одну вещь для примерки."}
        if upper_count > tryon_policy.MAX_UPPER_LAYERS:
            return {"error": f"Можно надеть не больше {tryon_policy.MAX_UPPER_LAYERS} слоёв верха."}
        # The whole look is one call to a general editor (fal_tryon).
        fal_model = fal_tryon.model_for(profile_name, sum(1 for content in (top_content, bottom_content, shoes_content, outer_content,
                                                                            top2_content, outer2_content, top3_content, top4_content, legwear_content)
                                                          if content) + len(accessories))
        look_model_name = f'fal:{fal_model.key}'

        cache_key = _cache_key_for_tryon_look(
            person_content,
            top_content,
            bottom_content,
            shoes_content,
            outer_content,
            tuck_mode_normalized,
            look_model_name,
            base_prompt,
            profile_name,
            f"{top_category.strip()}|{outer_category.strip()}"
            + (f"|{top2_category.strip()}|{outer2_category.strip()}|"
               + '|'.join(hashlib.sha256(content).hexdigest() if content else '-' for content in (top2_content, outer2_content))
               if layered else '')
            + (f"|{top3_category.strip()}|{top4_category.strip()}|"
               + '|'.join(hashlib.sha256(content).hexdigest() if content else '-' for content in (top3_content, top4_content))
               if top3_content or top4_content else '')
            + (f"|{json.dumps(slot_options, sort_keys=True)}" if slot_options else '')
            + (f"|legwear|{hashlib.sha256(legwear_content).hexdigest()}" if legwear_content else '')
            + ''.join(f"|{slot}|{hashlib.sha256(content).hexdigest()}" for slot, (content, _) in sorted(accessories.items()))
            + (f"|bag:{bag_category.strip()}" if 'bag' in accessories else ''),
            owner=device
        )
        request_id = request_id if isinstance(request_id, str) else ''
        if request_id and not re.fullmatch(r'[A-Za-z0-9_-]{16,96}', request_id):
            raise HTTPException(422, 'Некорректный идентификатор примерки.')
        job_id = request_id or f'legacy-{int(time.time() // 21600)}-{cache_key[:32]}'
        task_key = f'{device}:{job_id}'
        seed = int(hashlib.sha256(job_id.encode()).hexdigest()[:8], 16) % 2147483647
        garments = {slot: (content, mime) for slot, content, mime in [
            ('top', top_content, top_mime), ('bottom', bottom_content, bottom_mime),
            ('outer', outer_content, outer_mime), ('shoes', shoes_content, shoes_mime),
            ('top2', top2_content, top2_mime), ('outer2', outer2_content, outer2_mime),
            ('top3', top3_content, top3_mime), ('top4', top4_content, top4_mime), ('legwear', legwear_content, legwear_mime)
        ] if content}
        garments.update(accessories)
        slot_categories = {'top': top_category.strip(), 'outer': outer_category.strip(),
                           'top2': top2_category.strip(), 'outer2': outer2_category.strip(),
                           'top3': top3_category.strip(), 'top4': top4_category.strip(), 'bag': bag_category.strip()}
        # A hat the editor put on is the look's own: the photo's hair must not come back over it.
        keep_labels = (1,) if 'hat' in garments else ()
        # A layered look is two calls: the base look, then the upper layers over it.
        # Each takes TRYON_FAL_UNITS from the daily budget.
        fal_layer_pass = fal_tryon.layer_pass(list(garments))
        cost = fal_tryon.units() * (2 if fal_layer_pass else 1)

        async def _generate_look():
            started = time.monotonic()
            identity_task = None
            identity_photo = None
            if await asyncio.to_thread(_identity_known, person_content):
                # A photo read for an earlier look (its face was checked then): its kept face and
                # parsing are copied out, the parsing while the editor works.
                identity_photo = await asyncio.to_thread(_prepare_identity_source, person_content, None, True, True, device)
                prepared_identity = None
            else:
                # A new photo is read in full before paying: one that cannot be protected costs nothing.
                async with _cpu_stage():
                    prepared_identity = await asyncio.to_thread(_prepare_identity_source, person_content, None, False, True, device)

            def start_identity():
                nonlocal identity_task
                if identity_photo is not None and identity_task is None:
                    identity_task = asyncio.ensure_future(_finish_identity(person_content, identity_photo, device))
            try:
                return await _dress(started, start_identity, lambda: identity_task, prepared_identity)
            finally:
                # After a failed call nothing is restored: the parsing is let finish, its outcome unread.
                if identity_task is not None:
                    if identity_task.done():
                        identity_task.cancelled() or identity_task.exception()
                    else:
                        identity_task.add_done_callback(lambda task: task.cancelled() or task.exception())

        async def _dress(started, start_identity, identity_task, prepared_identity):
            names = ['outfit', 'layers'] if fal_layer_pass else ['outfit']
            timings = {'prepareSeconds': round(time.monotonic() - started, 2)}
            steps = []
            preview_url = None
            layer_warning = None
            charged = cost
            last_frame = None
            # The editor whose frame is shown: another one after a pose retry (_retry_if_drifted).
            look_used = look_model_name
            editor = fal_model

            async def publish(done, stage=None, preview_url=None):
                # Progress is best effort: a failed write never fails the paid work.
                try:
                    payload = {'progress': {'done': done, 'pending': [n for n in names if n not in done and n != stage],
                                            'stage': stage, 'total': len(names)}}
                    if preview_url:
                        payload['progress']['previewUrl'] = preview_url
                    await asyncio.to_thread(jobs.progress, device, job_id, payload)
                except Exception as exc:
                    print(f'Try-on progress unavailable: {type(exc).__name__}', flush=True)

            # What each garment's own photo shows (sleeves, length, opening, bulk), read once for every step below.
            garment_traits = await _garment_traits(garments, {'top': top_category.strip(), 'outer': outer_category.strip(), **slot_categories})
            async with httpx.AsyncClient(timeout=120.0, trust_env=False) as client:
                upper = [slot for slot in fal_tryon.UPPER_LAYERS if slot in garments] if fal_layer_pass else []
                await publish([], stage='outfit')
                jobs.attempt(device, job_id, fal_tryon.units())
                step_started = time.monotonic()
                worn = {slot: value for slot, value in garments.items() if slot not in upper}
                stand_in = fal_tryon.fallback_model(fal_model, len(garments))
                look_key = _refusal_key(person_content, garments)
                # This very look, refused by the main editor's filter before, starts at the stand-in: a refusal takes as long as a look.
                refused_before = stand_in is not None and fal_tryon.safety_checker() \
                    and await asyncio.to_thread(jobs.was_refused, device, look_key, fal_model.key)
                if refused_before:
                    editor, stand_in = stand_in, fal_model
                    look_used = f'fal:{editor.key}'
                try:
                    result = await _run_fal_look(client, editor, person_content, worn, top_category.strip(), outer_category.strip(),
                                                 tuck_mode_normalized, seed, slot_categories, slot_options, garment_traits,
                                                 before_submit=start_identity, deadline=fal_tryon.fallback_seconds() if stand_in else None)
                    if stand_in and result.get('blocked') and not refused_before:
                        await asyncio.to_thread(jobs.remember_refusal, device, look_key, editor.key)
                    # Refused by both editors, the look is not sent round again.
                    if stand_in and fal_tryon.may_stand_in(result) and not (refused_before and result.get('blocked')):
                        print(f'Try-on stand-in: model={editor.key}; seconds={time.monotonic() - step_started:.1f}; '
                              f'error={result.get("error")}; reason={result.get("reason") or "-"}; now={stand_in.key}', flush=True)
                        editor, look_used = stand_in, f'fal:{stand_in.key}'
                        result = await _run_fal_look(client, stand_in, person_content, worn, top_category.strip(), outer_category.strip(),
                                                     tuck_mode_normalized, seed, slot_categories, slot_options, garment_traits)
                except Exception:
                    # No look came: it costs the person nothing, whatever the provider bills us.
                    jobs.refund_attempt(device, job_id, fal_tryon.units())
                    raise
                elapsed = round(time.monotonic() - step_started, 2)
                steps.append({'step': 'outfit', 'result': result, 'durationSeconds': elapsed})
                print(f'Try-on timing: stage=outfit; model={editor.key}; seconds={elapsed}; '
                      f'fal_queue={result.get("queueSeconds")}; fal_run={result.get("runSeconds")}; raced={result.get("raced", 1)}; '
                      f'usd={result.get("costUsd")}; error={result.get("error")}; reason={result.get("reason") or "-"}; '
                      f'layers={",".join(f"{slot}:{slot_categories.get(slot) or slot}" for slot in fal_tryon.LOOK_ORDER if slot in garments)}; '
                      f'options={json.dumps(slot_options, ensure_ascii=False, sort_keys=True) if slot_options else "-"}', flush=True)
                if result.get('error') or not result.get('outputUrl'):
                    jobs.refund_attempt(device, job_id, fal_tryon.units())
                    return {'error': fal_tryon.user_error(result), 'steps': steps}
                current_model = result['outputUrl']
                if prepared_identity is None:
                    start_identity()
                    try:
                        prepared_identity = await identity_task()
                    except Exception as exc:
                        # The look is paid for: it is shown as the editor made it, with a note (below).
                        print(f'Try-on photo protection failed after the call: {type(exc).__name__}', flush=True)
                retry_model = fal_tryon.drift_retry_model(editor, len(garments)) \
                    if not upper and prepared_identity is not None else None
                if retry_model is not None:
                    current_model, last_frame, used_model = await _retry_if_drifted(
                        client, editor, retry_model, current_model, prepared_identity, timings,
                        lambda: _run_fal_look(client, retry_model, person_content, garments, top_category.strip(), outer_category.strip(),
                                              tuck_mode_normalized, seed, slot_categories, slot_options, garment_traits, race=1))
                    look_used = f'fal:{used_model.key}'
                if upper:
                    # The base look is shown while the layers go on; its face and
                    # background are the editor's until the final lock.
                    base_frame = None
                    try:
                        base_frame = await _load_image_from_url_or_data_url(client, current_model)
                        preview_url = await asyncio.to_thread(_stage_preview_url, prepared_identity, base_frame) \
                            if base_frame and prepared_identity is not None else None
                    except Exception as exc:
                        print(f'Try-on preview unavailable: {type(exc).__name__}', flush=True)
                    await publish(['outfit'], stage='layers', preview_url=preview_url)
                    jobs.attempt(device, job_id, fal_tryon.units())
                    step_started = time.monotonic()
                    try:
                        layered = await _run_fal_layers(client, editor, current_model, garments, upper, slot_categories, seed,
                                                        base_frame.size if base_frame is not None else None, garment_traits, slot_options)
                    except Exception as exc:
                        # The base look is paid for and stays; only this call failed.
                        print(f'Try-on layers failed: {type(exc).__name__}', flush=True)
                        layered = {'error': type(exc).__name__}
                    elapsed = round(time.monotonic() - step_started, 2)
                    steps.append({'step': 'layers', 'result': layered, 'durationSeconds': elapsed})
                    print(f'Try-on timing: stage=layers; model={editor.key}; seconds={elapsed}; '
                          f'usd={layered.get("costUsd")}; error={layered.get("error")}', flush=True)
                    if layered.get('outputUrl'):
                        current_model = layered['outputUrl']
                    else:
                        # The base look is paid for and correct; show it and say what is missing.
                        layer_warning = LAYERS_WARNING
                        jobs.refund_attempt(device, job_id, fal_tryon.units())
                        charged -= fal_tryon.units()
                if last_frame is None:
                    try:
                        last_frame = await _load_image_from_url_or_data_url(client, current_model)
                    except Exception as exc:
                        print(f'Try-on frame unavailable: {type(exc).__name__}', flush=True)
                await publish(names, stage='composite', preview_url=preview_url)

            # A second layer changes the same body region as the first one.
            changed_slots = sorted({tryon_policy.composite_slot(slot.rstrip('2'), slot_categories.get(slot, '') if slot != 'bottom' and slot != 'shoes' else '',
                                                                (garment_traits.get(slot) or {}).get('length'))
                                    for slot in garments})

            composite_started = time.monotonic()
            # The editor redraws the body: its frame is refitted.
            fit_allowance = body_fit.allowance(list(slot_categories.values()),
                                               [(garment_traits.get(slot) or {}).get('bulk') for slot in slot_categories])
            warning = None
            locked = True
            face_restored = False
            async with httpx.AsyncClient(timeout=30.0, trust_env=False) as output_client:
                if last_frame is None:
                    # Fetched before the CPU slot is taken: a download holds no slot.
                    last_frame = await _load_image_from_url_or_data_url(output_client, current_model)
                if prepared_identity is None:
                    # The photo could not be protected after the paid call: as after a rejected
                    # lock, the editor's own frame is shown with a note instead of losing the look.
                    if last_frame is None or not _env_bool('AI_TRYON_UNLOCKED_FALLBACK', True):
                        raise ValueError('Не удалось проверить результат примерки. Попробуй ещё раз.')
                    locked, warning = False, UNLOCKED_WARNING
                    locked_output_url = await asyncio.to_thread(_unlocked_output_url, person_content, last_frame)
                    print('Try-on composite: unlocked-fallback', flush=True)
                else:
                    async with _cpu_stage():
                        if fal_tryon.face_only():
                            # The editor's scene is kept whole; only the face is the photo's.
                            frame = last_frame
                            restored = await asyncio.to_thread(_face_only_output_url, frame, prepared_identity, fal_tryon.MIN_ASPECT,
                                                               fit_allowance, keep_labels) if frame is not None else None
                            if restored:
                                locked_output_url, face_restored, locked = restored, True, False
                                print('Try-on composite: face-restored', flush=True)
                        if not face_restored:
                            try:
                                locked_output_url = await _face_locked_output_url(
                                    output_client, person_content, current_model, changed_slots, prepared_identity,
                                    debug_context=(device, job_id), generated_image=last_frame,
                                )
                            except AlignmentRejected as exc:
                                if exc.frame is None or not _env_bool('AI_TRYON_UNLOCKED_FALLBACK', True):
                                    raise
                                locked = False
                                # The scene moved, but the face alone may still fit: the
                                # user then sees their own face on the generator's frame.
                                restored = await asyncio.to_thread(_face_restored_output_url, exc.frame, prepared_identity, fit_allowance, keep_labels)
                                if restored:
                                    locked_output_url, face_restored = restored, True
                                    print('Try-on composite: face-restored', flush=True)
                                else:
                                    # The credits are spent; show the provider's frame with an
                                    # explicit note rather than an error, and let the user
                                    # decide whether to regenerate.
                                    locked_output_url = await asyncio.to_thread(_unlocked_output_url, person_content, exc.frame)
                                    warning = UNLOCKED_WARNING
                                    print('Try-on composite: unlocked-fallback', flush=True)
            timings['compositeSeconds'] = round(time.monotonic() - composite_started, 2)
            timings['totalSeconds'] = round(time.monotonic() - started, 2)
            print(f'Try-on timing: prepare={timings["prepareSeconds"]}; composite={timings["compositeSeconds"]}; total={timings["totalSeconds"]}', flush=True)
            response = {
                "status": "succeeded",
                "outputUrl": locked_output_url,
                "steps": steps,
                "tuckModeUsed": tuck_mode_normalized,
                "qualityModeUsed": quality_mode_normalized,
                "modelUsed": look_used,
                "timings": timings,
                "identityLocked": locked,
                "faceRestored": face_restored,
                "creditsCharged": charged,
            }
            warning = ' · '.join(part for part in (warning, layer_warning) if part)
            if warning:
                response["warning"] = warning
            return response

        async def execute():
            await _TRYON_QUEUE.acquire(lambda position: _publish_queue_place(device, job_id, position))
            try:
                result = await _generate_look()
            except (ValueError, HTTPException) as exc:
                result = {'error': exc.detail if isinstance(exc, HTTPException) else str(exc)}
            except Exception as exc:
                print(f'Try-on job failed: {type(exc).__name__}')
                result = {'error': 'Не удалось завершить примерку. Создай новый вариант.'}
            finally:
                _TRYON_QUEUE.release()
            # Persist only the protected result, not unprotected provider URLs.
            if result.get('error'):
                result = {'status': 'failed', 'error': result['error']}
            elif result.get('steps'):
                result['steps'] = [{'step': step['step'], 'durationSeconds': step.get('durationSeconds'), 'result': {'status': step['result'].get('status')}} for step in result['steps']]
            result.update(jobId=job_id, updatedAt=int(time.time() * 1000))
            await asyncio.to_thread(jobs.finish, device, job_id, result)
            _TRYON_LOOK_INFLIGHT.pop(task_key, None)
            return result

        # A photo no try-on can come out right on is refused before anything is
        # reserved (photo_check.BLOCKING); a repeat of a known job is answered as before.
        if await asyncio.to_thread(jobs.get, device, job_id) is None:
            problems = await _blocking_photo_problems(person_content)
            if problems:
                print(f'Try-on refused: photo {",".join(problems)}', flush=True)
                return JSONResponse({'detail': photo_check.refusal(problems), 'photoProblems': problems}, status_code=422)
        access.throttle(device, 'tryon', _env_int('AI_TRYON_PER_MINUTE', 6))
        async with _TRYON_LOOK_LOCK:
            created, job = await asyncio.to_thread(jobs.start, device, job_id, cache_key, cost)
            if not created and job['status'] != 'running' and job['result']:
                return {**job['result'], 'cached': True}
            inflight_task = _TRYON_LOOK_INFLIGHT.get(task_key)
            if created:
                inflight_task = asyncio.create_task(execute())
                _TRYON_LOOK_INFLIGHT[task_key] = inflight_task
        if async_mode == 'true' or inflight_task is None:
            return JSONResponse({'status': 'processing', 'jobId': job_id}, status_code=202)
        return await asyncio.shield(inflight_task)
    except HTTPException:
        raise
    except ValueError as exc:
        return {"error": str(exc)}
    except Exception as exc:
        print(f'Try-on look failed: {type(exc).__name__}')
        return {"error": "Не удалось завершить примерку. Попробуй ещё раз."}
