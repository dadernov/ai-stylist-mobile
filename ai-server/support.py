"""«Написать в поддержку»: messages of the closed beta's testers.

A message is text, up to MAX_IMAGES screenshots and where the person was in
the app. It is always stored here first (sqlite `support_messages` and the
pictures under `support/<id>/`), then forwarded to a Telegram chat when
SUPPORT_TELEGRAM_BOT_TOKEN and SUPPORT_TELEGRAM_CHAT_ID are set. A failed
forward is logged and kept as `failed`; `manage.py support resend` tries again.

Every picture is decoded and saved anew: no EXIF (location, device) survives.
"""
import io
import json
import os
import re
import secrets
import shutil
import sqlite3
import threading
import time
from pathlib import Path

import httpx
from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_IMAGES = 4
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000
# A tall screenshot stays readable; anything larger is scaled down to this side.
MAX_SIDE = 3200
# 2000 characters fit the server's 8 KB limit on a text field even in emoji.
MAX_TEXT = 2000
PER_HOUR = 10
MINE_LIMIT = 50
# What a message asks for besides words: `more_tryons` = «Запросить ещё примерки» from the app's limit screens.
KINDS = {'more_tryons': 'ЗАПРОС ПРИМЕРОК', 'password_reset': 'СБРОС ПАРОЛЯ'}
# What the owner runs for each kind, named in the Telegram header (manage.py).
KIND_COMMANDS = {'more_tryons': 'grant', 'password_reset': 'password'}
# «Забыл пароль?» before signing in: the first line of the message, the login it is about.
PASSWORD_RESET_LINE = 'Сброс пароля для логина {login}'
# A signed-out request names a login it cannot prove: few of them from one address, few for one login.
RESET_PER_ADDRESS_PER_HOUR = 3
RESET_PER_LOGIN_PER_HOUR = 2
ID = re.compile(r'^[a-f0-9]{16}$')
# Telegram: a caption holds 1024 characters, a message 4096.
CAPTION_LIMIT = 1024
MESSAGE_LIMIT = 4096

_lock = threading.Lock()
_connection = None


def _root():
    return Path(os.getenv('AI_SUPPORT_DIR', Path(__file__).parent / 'support'))


def _database_path():
    return Path(os.getenv('AI_SUPPORT_DB', Path(__file__).parent / 'support.sqlite3'))


def _database():
    global _connection
    if _connection is None:
        path = _database_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        _connection = sqlite3.connect(str(path), check_same_thread=False)
        _connection.execute("""CREATE TABLE IF NOT EXISTS support_messages (
            id TEXT PRIMARY KEY, login TEXT NOT NULL, text TEXT NOT NULL, screen TEXT NOT NULL DEFAULT '',
            app_version TEXT NOT NULL DEFAULT '', platform TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT '',
            images TEXT NOT NULL DEFAULT '[]', created_at REAL NOT NULL, status TEXT NOT NULL DEFAULT 'received',
            forwarded TEXT NOT NULL DEFAULT 'pending', forward_error TEXT NOT NULL DEFAULT '', forwarded_at REAL)""")
        _connection.execute('CREATE INDEX IF NOT EXISTS support_by_login ON support_messages(login, created_at)')
        # Added after the first beta deploy: a table made then gets the column now.
        columns = {row[1] for row in _connection.execute('PRAGMA table_info(support_messages)')}
        if 'kind' not in columns:
            _connection.execute("ALTER TABLE support_messages ADD COLUMN kind TEXT NOT NULL DEFAULT ''")
        _connection.commit()
    return _connection


def reset_state_for_tests():
    global _connection
    with _lock:
        if _connection is not None:
            _connection.close()
        _connection = None


def iso(seconds):
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(seconds))


def _clean(value, limit):
    value = value if isinstance(value, str) else ''
    return ''.join(ch for ch in value.strip() if ch.isprintable())[:limit]


def _clean_text(value):
    value = value if isinstance(value, str) else ''
    # Line breaks stay; other control characters do not.
    value = ''.join(ch for ch in value.replace('\r\n', '\n') if ch.isprintable() or ch in '\n\t').strip()
    if len(value) > MAX_TEXT:
        raise HTTPException(422, f'Сообщение длиннее {MAX_TEXT} символов. Сократи его или раздели на два.')
    return value


def reencode(content):
    """(bytes, extension) of the picture drawn anew: no EXIF or other metadata, upright, at most MAX_SIDE."""
    if not content:
        raise HTTPException(422, 'Пустой файл вместо скриншота.')
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(413, 'Каждый скриншот — не больше 5 МБ.')
    try:
        with Image.open(io.BytesIO(content)) as source:
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(413, 'Скриншот слишком большой: не больше 25 мегапикселей.')
            lossless = source.format == 'PNG'
            image = ImageOps.exif_transpose(source)
            image.load()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, 'Не удалось открыть скриншот. Подойдут JPEG, PNG или HEIC, сохранённый как JPEG.')
    if image.mode not in ('RGB', 'RGBA', 'L'):
        image = image.convert('RGBA' if 'A' in image.getbands() or 'transparency' in image.info else 'RGB')
    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    # Only the pixels go into the new file.
    clean = Image.frombytes(image.mode, image.size, image.tobytes())
    out = io.BytesIO()
    if lossless:
        clean.save(out, 'PNG', optimize=True)
        return out.getvalue(), 'png'
    clean.convert('RGB').save(out, 'JPEG', quality=88)
    return out.getvalue(), 'jpg'


def _folder(message_id):
    if not ID.match(message_id or ''):
        raise HTTPException(404, 'Сообщение не найдено.')
    return _root() / message_id


def clean_kind(value):
    """A known kind (KINDS) or '' for an ordinary message: anything else is not stored."""
    value = value.strip() if isinstance(value, str) else ''
    return value if value in KINDS else ''


def submit(login, text='', screen='', app_version='', platform='', language='', images=(), now=None, kind=''):
    """Store one message. `images` are the uploaded bytes; `kind` one of KINDS or ''. Returns the stored row."""
    now = time.time() if now is None else now
    kind = clean_kind(kind)
    text = _clean_text(text)
    images = [content for content in images if content is not None]
    if len(images) > MAX_IMAGES:
        raise HTTPException(422, f'Можно прикрепить не больше {MAX_IMAGES} скриншотов.')
    if not text and not images:
        raise HTTPException(422, 'Напиши, что случилось, или прикрепи скриншот.')
    with _lock:
        sent = _database().execute('SELECT COUNT(*) FROM support_messages WHERE login=? AND created_at>?',
                                   (login, now - 3600)).fetchone()[0]
    if sent >= PER_HOUR:
        raise HTTPException(429, 'Слишком много сообщений за час. Напиши чуть позже — всё прежнее уже у нас.')
    # Every picture is read before anything is written: one bad file stores nothing.
    pictures = [reencode(content) for content in images]
    message_id = secrets.token_hex(8)
    folder = _folder(message_id)
    names = []
    try:
        if pictures:
            folder.mkdir(parents=True, exist_ok=False)
            for index, (data, extension) in enumerate(pictures, 1):
                name = f'{index}.{extension}'
                (folder / name).write_bytes(data)
                names.append(name)
        row = (message_id, login, text, _clean(screen, 120), _clean(app_version, 40), _clean(platform, 20),
               _clean(language, 12), json.dumps(names), now, kind)
        with _lock:
            db = _database()
            with db:
                # The hour's count again, under the lock: parallel sends do not slip past it.
                if db.execute('SELECT COUNT(*) FROM support_messages WHERE login=? AND created_at>?',
                              (login, now - 3600)).fetchone()[0] >= PER_HOUR:
                    raise HTTPException(429, 'Слишком много сообщений за час. Напиши чуть позже — всё прежнее уже у нас.')
                db.execute('INSERT INTO support_messages (id, login, text, screen, app_version, platform, language, images, created_at, kind) '
                           'VALUES (?,?,?,?,?,?,?,?,?,?)', row)
    except BaseException:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return get(message_id)


_FIELDS = 'id, login, text, screen, app_version, platform, language, images, created_at, status, forwarded, forward_error, forwarded_at, kind'


def _row(row):
    if row is None:
        return None
    record = dict(zip([key.strip() for key in _FIELDS.split(',')], row))
    record['images'] = json.loads(record['images'] or '[]')
    return record


def get(message_id):
    with _lock:
        return _row(_database().execute(f'SELECT {_FIELDS} FROM support_messages WHERE id=?', (message_id,)).fetchone())


def image_paths(record):
    folder = _root() / record['id']
    return [folder / name for name in record['images']]


def mine(login, limit=MINE_LIMIT):
    """What the app lists under the form: the person's own messages, newest first."""
    with _lock:
        rows = _database().execute(f'SELECT {_FIELDS} FROM support_messages WHERE login=? ORDER BY created_at DESC LIMIT ?',
                                   (login, limit)).fetchall()
    return [{'id': record['id'], 'text': record['text'], 'createdAt': iso(record['created_at']), 'status': record['status'],
             'screen': record['screen'], 'images': len(record['images']), 'kind': record['kind']} for record in map(_row, rows)]


def listing(login=None, limit=20, forwarded=None):
    query, params = f'SELECT {_FIELDS} FROM support_messages', []
    where = []
    if login:
        where.append('login=?'); params.append(login)
    if forwarded:
        where.append('forwarded IN (%s)' % ','.join('?' * len(forwarded))); params.extend(forwarded)
    if where:
        query += ' WHERE ' + ' AND '.join(where)
    query += ' ORDER BY created_at DESC LIMIT ?'
    params.append(limit)
    with _lock:
        return [_row(row) for row in _database().execute(query, params).fetchall()]


def purge_owner(login):
    """Account deletion: the person's messages and pictures go too (copies already sent to Telegram stay there)."""
    if _connection is None and not _database_path().exists():
        return
    with _lock:
        db = _database()
        ids = [row[0] for row in db.execute('SELECT id FROM support_messages WHERE login=?', (login,)).fetchall()]
        with db:
            db.execute('DELETE FROM support_messages WHERE login=?', (login,))
    for message_id in ids:
        shutil.rmtree(_root() / message_id, ignore_errors=True)


# --- Telegram ---------------------------------------------------------------

def telegram_settings():
    token = os.getenv('SUPPORT_TELEGRAM_BOT_TOKEN', '').strip()
    chat = os.getenv('SUPPORT_TELEGRAM_CHAT_ID', '').strip()
    api = os.getenv('SUPPORT_TELEGRAM_API', 'https://api.telegram.org').strip().rstrip('/')
    return (token, chat, api) if token and chat else None


def _header(record):
    device = ' '.join(part for part in (record['platform'], record['app_version']) if part)
    lines = [f'TryLook бета · {record["login"]}', f'Экран: {record["screen"] or "—"}']
    if record.get('kind') in KINDS:
        # First, so it shows in the chat list: the person is out of try-ons and asks for more (manage.py grant), or
        # has forgotten the password (manage.py password).
        lines.insert(0, f'{KINDS[record["kind"]]} · manage.py {KIND_COMMANDS.get(record["kind"], "grant")} {record["login"]}')
    if device or record['language']:
        lines.append(' · '.join(part for part in (device, record['language']) if part))
    lines.append(f'#{record["id"]}')
    return '\n'.join(lines)


def _call(client, api, token, method, data, files=None):
    response = client.post(f'{api}/bot{token}/{method}', data=data, files=files)
    try:
        payload = response.json()
    except ValueError:
        payload = {}
    if response.status_code != 200 or not payload.get('ok'):
        raise RuntimeError(f'{method}: HTTP {response.status_code} {payload.get("description", "")}'.strip())


def _send(client, settings, record):
    token, chat, api = settings
    header = _header(record)
    full = f'{header}\n\n{record["text"]}' if record['text'] else header
    paths = image_paths(record)
    if not paths:
        _call(client, api, token, 'sendMessage', {'chat_id': chat, 'text': full[:MESSAGE_LIMIT]})
        return
    caption = full if len(full) <= CAPTION_LIMIT else header
    files = {f'p{index}': (path.name, path.read_bytes(), 'image/png' if path.suffix == '.png' else 'image/jpeg')
             for index, path in enumerate(paths)}
    if len(paths) == 1:
        # A media group needs two pictures at least.
        _call(client, api, token, 'sendPhoto', {'chat_id': chat, 'caption': caption, 'photo': 'attach://p0'}, files)
    else:
        media = [{'type': 'photo', 'media': f'attach://p{index}', **({'caption': caption} if index == 0 else {})}
                 for index in range(len(paths))]
        _call(client, api, token, 'sendMediaGroup', {'chat_id': chat, 'media': json.dumps(media, ensure_ascii=False)}, files)
    if caption != full:
        _call(client, api, token, 'sendMessage', {'chat_id': chat, 'text': full[:MESSAGE_LIMIT]})


def _mark(message_id, forwarded, error=''):
    with _lock:
        db = _database()
        with db:
            db.execute('UPDATE support_messages SET forwarded=?, forward_error=?, forwarded_at=? WHERE id=?',
                       (forwarded, error[:500], time.time() if forwarded == 'sent' else None, message_id))


def forward(message_id, client=None):
    """Send a stored message to the Telegram chat: 'sent', 'failed' or 'off' (not configured). Never raises."""
    record = get(message_id)
    if record is None:
        return 'missing'
    settings = telegram_settings()
    if settings is None:
        _mark(message_id, 'off')
        return 'off'
    try:
        if client is None:
            with httpx.Client(timeout=30.0) as own:
                _send(own, settings, record)
        else:
            _send(client, settings, record)
    except Exception as exc:
        # The token is part of the URL: it never reaches the log or the table.
        error = f'{type(exc).__name__}: {exc}'.replace(settings[0], '***')
        print(f'Support forward failed: {message_id}: {error}', flush=True)
        _mark(message_id, 'failed', error)
        return 'failed'
    _mark(message_id, 'sent')
    return 'sent'
