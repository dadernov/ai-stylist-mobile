"""Telegram admin bot of the closed beta: accounts and grants, statistics, support, a daily digest and alerts.

A separate long-polling process (deploy/wardrobe-tgbot.service) next to wardrobe-ai, with the same environment
file and the same bot as the support forwarding (support.py): SUPPORT_TELEGRAM_BOT_TOKEN, SUPPORT_TELEGRAM_CHAT_ID.

Who may command it: user ids in ADMIN_TELEGRAM_IDS (comma-separated; empty = nobody), writing in the support group
(SUPPORT_TELEGRAM_CHAT_ID) or in a private chat with the bot. Everything else is ignored without an answer.

Commands (README, «Telegram-бот»): /new_user Имя Фамилия, /grant, /restart_grant, /revoke, /users, /stats, /support,
/resend, /help. Every day at DIGEST_HOUR (Moscow) yesterday's numbers go to the group; every ALERT_EVERY seconds
the bot checks for fal balance errors, a failing run of try-ons and an unreachable server.

Its own state (the getUpdates offset, the day of the last digest, sent alerts, recent /new_user) lives in a small
sqlite, TGBOT_STATE_DB. Statistics read the server's databases through read-only connections.
"""
import datetime
import html
import os
import re
import secrets
import sqlite3
import subprocess
import sys
import time
import traceback
import unicodedata
import zoneinfo
from pathlib import Path

import httpx

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import accounts  # noqa: E402
import grants  # noqa: E402
import jobs  # noqa: E402
import manage  # noqa: E402
import support  # noqa: E402

MSK = zoneinfo.ZoneInfo('Europe/Moscow')
EXPO_LINK = 'exps://58019781e7eae9e76485bd0dc07c799f.62.60.238.183.nip.io'
HEALTH_URL = 'http://127.0.0.1:8000/docs'
# No 0/O/o, 1/l/I: a password read aloud or retyped from a screenshot comes out right.
PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
PASSWORD_LENGTH = 12
NAME_WAIT_SECONDS = 300
DOUBLE_TAP_SECONDS = 60
PAGE_SIZE = 20
MESSAGE_LIMIT = 4000
DIGEST_HOUR = 10
ALERT_EVERY = 300
ALERT_REPEAT = 3600
ALERT_WINDOW = 600
FAILURE_SAMPLE = 10
IGNORED_LOG_SECONDS = 3600
POLL_SECONDS = 25
SUPPORT_DEFAULT, SUPPORT_MAX = 5, 30
try:
    from fal_tryon import BALANCE_ERROR
except Exception:  # pragma: no cover - the text as of 2026-12
    BALANCE_ERROR = 'Примерочная временно недоступна: закончился баланс генерации. Попробуй позже.'

TRANSLIT = {'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i',
            'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
            'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '',
            'э': 'e', 'ю': 'yu', 'я': 'ya', 'і': 'i', 'ї': 'yi', 'є': 'ye', 'ґ': 'g'}

HELP = """<b>Команды</b>
/new_user Маша Иванова — аккаунт + 25 примерок на 30 дней; логин и пароль в ответе (или /new_user и имя следующим сообщением)
/grant логин [примерок] [дней] — выдать или изменить грант (по умолчанию 25 на 30)
/restart_grant логин — начать период заново с полным запасом
/revoke логин — отозвать грант (снова суточный лимит)
/users [страница] — кто в бете: потрачено, осталось, последняя примерка
/stats [today|week|month] — примерки, кредиты, пользователи, поддержка (по умолчанию неделя)
/support [N] — последние N сообщений в поддержку (по умолчанию 5)
/resend — переслать сюда сообщения поддержки, которые не ушли
Каждый день в 10:00 МСК — сводка за вчера; тревоги — сразу."""

COMMAND_MENU = [('new_user', 'Новый аккаунт: имя и фамилия'), ('grant', 'Выдать или изменить грант'),
                ('restart_grant', 'Начать период заново'), ('revoke', 'Отозвать грант'), ('users', 'Кто в бете'),
                ('stats', 'Статистика: today, week, month'), ('support', 'Последние сообщения в поддержку'),
                ('resend', 'Переслать неотправленные'), ('help', 'Список команд')]


def log(text):
    print(f'tgbot: {text}', flush=True)


def esc(value):
    return html.escape(str(value if value is not None else ''), quote=False)


# --- small pure helpers ------------------------------------------------------

def admin_ids(raw=None):
    raw = os.getenv('ADMIN_TELEGRAM_IDS', '') if raw is None else raw
    ids = set()
    for part in raw.replace(';', ',').split(','):
        part = part.strip()
        if re.fullmatch(r'-?\d+', part):
            ids.add(int(part))
    return ids


def parse_command(text, username=''):
    """('command', 'arguments') of '/command@bot arguments', or None for another bot's command or no command."""
    text = (text or '').strip()
    if not text.startswith('/'):
        return None
    head, _, rest = text.partition(' ')
    if '\n' in head:
        head, _, more = head.partition('\n')
        rest = (more + ' ' + rest).strip()
    name, _, bot = head[1:].partition('@')
    if bot and username and bot.lower() != username.lower():
        return None
    if not re.fullmatch(r'[A-Za-z0-9_]{1,32}', name):
        return None
    return name.lower(), rest.strip()


def clean_name(text):
    text = ''.join(ch for ch in (text or '') if ch.isprintable())
    text = ' '.join(text.split())[:80]
    return text if any(ch.isalpha() for ch in text) else ''


def login_base(full_name):
    """«Маша Иванова» -> 'masha.ivanova': lowercase ASCII words joined by dots, hyphens kept inside a word."""
    words = []
    for word in full_name.lower().split():
        out = []
        for ch in word:
            if ch in TRANSLIT:
                out.append(TRANSLIT[ch])
            elif ch == '-':
                out.append('-')
            else:
                # Latin with accents: é -> e, ü -> u; anything else (emoji, CJK) drops out.
                plain = unicodedata.normalize('NFKD', ch).encode('ascii', 'ignore').decode()
                out.append(''.join(c for c in plain if c.isalnum()))
        word = re.sub(r'-+', '-', ''.join(out)).strip('-')
        if word:
            words.append(word)
    base = '.'.join(words)
    # Room for a collision suffix (2..99) inside the 32 characters accounts.LOGIN_PATTERN allows.
    return base[:30].rstrip('.-')


def new_password():
    return ''.join(secrets.choice(PASSWORD_ALPHABET) for _ in range(PASSWORD_LENGTH))


def split_message(text, limit=MESSAGE_LIMIT):
    chunks, current = [], ''
    for line in text.split('\n'):
        while len(line) > limit:
            if current:
                chunks.append(current)
                current = ''
            chunks.append(line[:limit])
            line = line[limit:]
        if current and len(current) + 1 + len(line) > limit:
            chunks.append(current)
            current = line
        else:
            current = f'{current}\n{line}' if current else line
    if current.strip():
        chunks.append(current)
    return chunks or ['—']


def short(text, limit=150):
    text = ' '.join((text or '').split())
    return text if len(text) <= limit else text[:limit - 1] + '…'


def local(seconds):
    return datetime.datetime.fromtimestamp(seconds, MSK)


def ddmm(seconds):
    return local(seconds).strftime('%d.%m') if seconds else '—'


def ddmmyyyy(seconds):
    return local(seconds).strftime('%d.%m.%Y') if seconds else '—'


def hhmm(seconds):
    return local(seconds).strftime('%d.%m %H:%M') if seconds else '—'


def plural(number, one, few, many):
    number = abs(int(number))
    if number % 10 == 1 and number % 100 != 11:
        return one
    if 2 <= number % 10 <= 4 and not 12 <= number % 100 <= 14:
        return few
    return many


def sender_tag(message):
    user = message.get('from') or {}
    return f'tg:@{user["username"]}' if user.get('username') else f'tg:{user.get("id", "?")}'


# --- the server's databases, read-only -----------------------------------------

def quota_path():
    return Path(os.getenv('AI_QUOTA_DB', HERE / 'quota.sqlite3'))


def accounts_path():
    return Path(os.getenv('AI_ACCOUNTS_DB', HERE / 'accounts.sqlite3'))


def support_path():
    return Path(os.getenv('AI_SUPPORT_DB', HERE / 'support.sqlite3'))


def read_only(path):
    """A read-only connection, or None when the file is not there: the bot never creates the server's databases."""
    path = Path(path)
    if not path.exists():
        return None
    return sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True, timeout=5)


def _tables(db):
    return {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def utc_day(seconds):
    return time.strftime('%Y-%m-%d', time.gmtime(seconds))


def collect_stats(start, end, journal=None):
    """Numbers of [start, end): None where there is nothing to read them from."""
    data = {'started': 0, 'succeeded': 0, 'failed': 0, 'running': 0, 'credits': 0, 'active': 0,
            'new_users': None, 'support': None, 'more_tryons': None, 'granted': None,
            'photo_refusals': None, 'fal_usd': None, 'journal': False}
    db = read_only(quota_path())
    if db is not None:
        try:
            tables = _tables(db)
            if 'tryon_jobs' in tables:
                # `day` (UTC) comes before the large `result` in the row: it narrows the scan cheaply.
                row = db.execute(
                    "SELECT COUNT(*), COALESCE(SUM(status='succeeded'),0), COALESCE(SUM(status='failed'),0), "
                    "COALESCE(SUM(status='running'),0), "
                    "COALESCE(SUM(CASE WHEN status='running' THEN reserved ELSE attempted END),0), COUNT(DISTINCT owner) "
                    "FROM tryon_jobs WHERE day>=? AND created>=? AND created<?",
                    (utc_day(start - 86400), start, end)).fetchone()
                for key, value in zip(('started', 'succeeded', 'failed', 'running', 'credits', 'active'), row):
                    data[key] = value or 0
            if 'grants' in tables:
                data['granted'] = db.execute('SELECT COUNT(*) FROM grants WHERE revoked_at IS NULL').fetchone()[0]
        finally:
            db.close()
    db = read_only(accounts_path())
    if db is not None:
        try:
            if 'users' in _tables(db):
                data['new_users'] = db.execute('SELECT COUNT(*) FROM users WHERE created_at>=? AND created_at<?',
                                               (start, end)).fetchone()[0]
        finally:
            db.close()
    db = read_only(support_path())
    if db is not None:
        try:
            if 'support_messages' in _tables(db):
                columns = {row[1] for row in db.execute('PRAGMA table_info(support_messages)')}
                more = "COALESCE(SUM(kind='more_tryons'),0)" if 'kind' in columns else '0'
                data['support'], data['more_tryons'] = db.execute(
                    f'SELECT COUNT(*), {more} FROM support_messages WHERE created_at>=? AND created_at<?', (start, end)).fetchone()
        finally:
            db.close()
    lines = journal(start, end, 'usd=|Try-on refused: photo') if journal else None
    if lines is not None:
        data['journal'] = True
        data['photo_refusals'] = sum(1 for line in lines if 'Try-on refused: photo' in line)
        data['fal_usd'] = round(sum(float(value) for line in lines for value in re.findall(r'usd=([0-9]+(?:\.[0-9]+)?)', line)), 2)
    return data


def read_journal(start, end, pattern):
    """wardrobe-ai's journal lines of [start, end) matching `pattern`, or None when this user cannot read the journal."""
    command = ['journalctl', '-u', 'wardrobe-ai', '--since', f'@{int(start)}', '--until', f'@{int(end)}',
               '--no-pager', '-o', 'cat', '--grep', pattern]
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    error = (done.stderr or '').lower()
    # Without -q journalctl says so when it sees only part of the journal: that is no data either.
    if any(word in error for word in ('permission', 'no journal files', 'not seeing')) or done.returncode not in (0, 1):
        return None
    if done.returncode == 1 and error.strip() and 'no entries' not in error:
        return None
    return [line for line in done.stdout.splitlines() if not line.startswith('-- ')]


def plans(db, logins, now=None):
    """{login: jobs plan} through the read-only connection; {} when the tables are not there yet."""
    if db is None or not {'tryon_jobs', 'grants', 'usage'} <= _tables(db):
        return {}
    result = {}
    for login in logins:
        try:
            result[login] = jobs._plan(db, login, now)
        except sqlite3.Error:
            pass
    return result


def plan_words(plan):
    if not plan:
        return '—'
    if plan['kind'] == 'beta':
        renews = datetime.datetime.strptime(plan['renewsAt'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)
        return f'{plan["used"]} из {plan["credits"]}, осталось {plan["remaining"]}, обновится {ddmm(renews.timestamp())}'
    if plan['credits'] is None:
        return f'без гранта, сегодня {plan["used"]}'
    return f'без гранта, сегодня {plan["used"]} из {plan["credits"]}'


def beta_users(now=None):
    """Accounts with their plan, grant and last try-on, newest first."""
    db = read_only(accounts_path())
    if db is None:
        return []
    try:
        users = db.execute('SELECT login, display_name, created_at FROM users ORDER BY created_at DESC, login').fetchall()
    finally:
        db.close()
    logins = [row[0] for row in users]
    last, grant_rows, plan_by_login = {}, {}, {}
    db = read_only(quota_path())
    if db is not None:
        try:
            tables = _tables(db)
            if 'tryon_jobs' in tables:
                last = dict(db.execute('SELECT owner, MAX(created) FROM tryon_jobs GROUP BY owner').fetchall())
            if 'grants' in tables:
                grant_rows = {row[0]: {'revoked_at': row[1], 'credits': row[2]}
                              for row in db.execute('SELECT login, revoked_at, credits FROM grants').fetchall()}
            plan_by_login = plans(db, logins, now)
        finally:
            db.close()
    result = []
    for login, name, created in users:
        grant = grant_rows.get(login)
        status = 'без гранта' if grant is None else ('грант' if grant['revoked_at'] is None else f'отозван {ddmm(grant["revoked_at"])}')
        result.append({'login': login, 'name': name or '', 'created': created, 'status': status,
                       'plan': plan_by_login.get(login), 'last': last.get(login)})
    return result


def pending_requests(since, now=None):
    """«Запросить ещё примерки» since `since`, one per login, unless the login's grant changed after the request."""
    db = read_only(support_path())
    if db is None:
        return []
    try:
        columns = {row[1] for row in db.execute('PRAGMA table_info(support_messages)')} if 'support_messages' in _tables(db) else set()
        if 'kind' not in columns:
            return []
        rows = db.execute("SELECT login, MAX(created_at) FROM support_messages WHERE kind='more_tryons' AND created_at>=? "
                          'GROUP BY login ORDER BY MAX(created_at)', (since,)).fetchall()
    finally:
        db.close()
    if not rows:
        return []
    updated, plan_by_login = {}, {}
    db = read_only(quota_path())
    if db is not None:
        try:
            if 'grants' in _tables(db):
                updated = dict(db.execute('SELECT login, updated_at FROM grants').fetchall())
            plan_by_login = plans(db, [row[0] for row in rows], now)
        finally:
            db.close()
    return [{'login': login, 'at': at, 'plan': plan_by_login.get(login)}
            for login, at in rows if not (updated.get(login) or 0) > at]


def stats_lines(data):
    lines = [f'Примерки: {data["started"]} начато · {data["succeeded"]} готово · {data["failed"]} '
             f'{plural(data["failed"], "ошибка", "ошибки", "ошибок")}'
             + (f' · {data["running"]} идёт' if data['running'] else ''),
             f'Кредитов потрачено: {data["credits"]}',
             f'Активных пользователей: {data["active"]} · новых аккаунтов: '
             + ('нет данных' if data['new_users'] is None else str(data['new_users']))]
    if data['support'] is None:
        lines.append('Поддержка: нет данных')
    else:
        lines.append(f'Поддержка: {data["support"]} {plural(data["support"], "сообщение", "сообщения", "сообщений")}, '
                     f'из них запросов примерок: {data["more_tryons"]}')
    if data['journal']:
        lines.append(f'Отказов по фото: {data["photo_refusals"]} · расход fal ≈ ${data["fal_usd"]:.2f}')
    else:
        lines.append('Отказов по фото и расход fal: нет данных (журнал сервера боту недоступен)')
    if data['granted'] is not None:
        lines.append(f'Сейчас с грантом: {data["granted"]}')
    return lines


# --- the bot's own state -------------------------------------------------------

class State:
    def __init__(self, path=None):
        path = Path(path or os.getenv('TGBOT_STATE_DB', HERE / 'tgbot.sqlite3'))
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(path), timeout=10)
        with self.db:
            self.db.execute('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
            self.db.execute('CREATE TABLE IF NOT EXISTS alerts (key TEXT PRIMARY KEY, sent REAL NOT NULL)')
            self.db.execute('CREATE TABLE IF NOT EXISTS created (name TEXT PRIMARY KEY, login TEXT NOT NULL, at REAL NOT NULL)')

    def get(self, key, default=None):
        row = self.db.execute('SELECT value FROM kv WHERE key=?', (key,)).fetchone()
        return row[0] if row else default

    def set(self, key, value):
        with self.db:
            self.db.execute('INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, str(value)))

    def alert_due(self, key, now):
        row = self.db.execute('SELECT sent FROM alerts WHERE key=?', (key,)).fetchone()
        return row is None or now - row[0] >= ALERT_REPEAT

    def alert_sent(self, key, now):
        with self.db:
            self.db.execute('INSERT INTO alerts(key, sent) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET sent=excluded.sent', (key, now))

    def alert_active(self, key):
        return self.db.execute('SELECT 1 FROM alerts WHERE key=?', (key,)).fetchone() is not None

    def alert_clear(self, key):
        with self.db:
            self.db.execute('DELETE FROM alerts WHERE key=?', (key,))

    def recent_user(self, name, since):
        row = self.db.execute('SELECT login FROM created WHERE name=? AND at>=?', (name, since)).fetchone()
        return row[0] if row else None

    def remember_user(self, name, login, now):
        with self.db:
            self.db.execute('INSERT INTO created(name, login, at) VALUES(?, ?, ?) '
                            'ON CONFLICT(name) DO UPDATE SET login=excluded.login, at=excluded.at', (name, login, now))
            self.db.execute('DELETE FROM created WHERE at<?', (now - 86400,))


# --- Telegram ------------------------------------------------------------------

class TelegramError(RuntimeError):
    def __init__(self, text, status=0):
        super().__init__(text)
        self.status = status


class Telegram:
    """Bot API over httpx. Errors never carry the token: it is part of every URL."""

    def __init__(self, token, api='https://api.telegram.org', client=None):
        self.token, self.api = token, api.rstrip('/')
        self.client = client or httpx.Client(timeout=40.0)

    def call(self, method, payload=None, files=None, timeout=40.0):
        url = f'{self.api}/bot{self.token}/{method}'
        try:
            if files:
                response = self.client.post(url, data={key: str(value) for key, value in (payload or {}).items()},
                                            files=files, timeout=timeout)
            else:
                response = self.client.post(url, json=payload or {}, timeout=timeout)
        except Exception as exc:
            raise TelegramError(f'{method}: {type(exc).__name__}: {exc}'.replace(self.token, '***')) from None
        try:
            body = response.json()
        except ValueError:
            body = {}
        if response.status_code != 200 or not body.get('ok'):
            text = f'{method}: HTTP {response.status_code} {body.get("description", "")}'.strip()
            raise TelegramError(text.replace(self.token, '***'), response.status_code)
        return body.get('result')


def expo_qr_png(link=EXPO_LINK):
    """The link as a QR picture (OpenCV, already on the server), or None."""
    try:
        import cv2
        code = cv2.QRCodeEncoder.create().encode(link)
        code = cv2.resize(code, None, fx=10, fy=10, interpolation=cv2.INTER_NEAREST)
        code = cv2.copyMakeBorder(code, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=255)
        ok, data = cv2.imencode('.png', code)
        return data.tobytes() if ok else None
    except Exception as exc:
        log(f'QR not made: {type(exc).__name__}')
        return None


def server_alive(url=None):
    url = url or os.getenv('TGBOT_HEALTH_URL', HEALTH_URL)
    try:
        return httpx.get(url, timeout=10.0).status_code < 500
    except Exception:
        return False


# --- the bot -------------------------------------------------------------------

class Bot:
    def __init__(self, telegram, chat_id, admins, state, clock=time.time, journal=read_journal, alive=server_alive,
                 sleep=time.sleep, qr=expo_qr_png):
        self.telegram, self.chat_id, self.admins, self.state = telegram, str(chat_id).strip(), set(admins), state
        self.clock, self.journal, self.alive, self.sleep, self.qr = clock, journal, alive, sleep, qr
        self.username = ''
        self.started = clock()
        # Never polled before: whatever waits in the queue was written before the bot existed.
        self.first_run = state.get('offset') is None
        self.pending = {}
        self.ignored = {}
        self.last_alert_check = 0.0
        self.expo_link = os.getenv('TGBOT_EXPO_LINK', EXPO_LINK).strip() or EXPO_LINK
        self.commands = {'help': self.cmd_help, 'start': self.cmd_help, 'new_user': self.cmd_new_user,
                         'grant': self.cmd_grant, 'restart_grant': self.cmd_restart_grant, 'revoke': self.cmd_revoke,
                         'users': self.cmd_users, 'stats': self.cmd_stats, 'support': self.cmd_support,
                         'resend': self.cmd_resend, 'cancel': self.cmd_cancel}

    # Sending.

    def send(self, chat_id, text, **extra):
        last = None
        for chunk in split_message(text):
            last = self.telegram.call('sendMessage', {'chat_id': chat_id, 'text': chunk, 'parse_mode': 'HTML',
                                                      'link_preview_options': {'is_disabled': True}, **extra})
        return last

    def send_group(self, text):
        return self.send(self.chat_id, text)

    # Start-up.

    def introduce(self):
        try:
            self.username = (self.telegram.call('getMe') or {}).get('username', '') or ''
        except TelegramError as exc:
            log(f'getMe failed: {exc}')
        try:
            self.telegram.call('setMyCommands', {'commands': [{'command': name, 'description': text} for name, text in COMMAND_MENU]})
        except TelegramError as exc:
            log(f'setMyCommands failed: {exc}')

    # Updates.

    def poll(self, timeout=POLL_SECONDS):
        stored = self.state.get('offset')
        payload = {'timeout': timeout, 'allowed_updates': ['message']}
        if stored is not None:
            payload['offset'] = int(stored)
        updates = self.telegram.call('getUpdates', payload, timeout=timeout + 15) or []
        for update in updates:
            # The offset is saved before the update is handled: a crash halfway loses one command
            # rather than running it twice (a second account, a second grant).
            self.state.set('offset', int(update['update_id']) + 1)
            if self.first_run and (update.get('message') or {}).get('date', 0) < self.started:
                continue
            try:
                self.process(update)
            except Exception as exc:
                log(f'update {update.get("update_id")} failed: {type(exc).__name__}: {exc}')
                traceback.print_exc()
        return len(updates)

    def authorised(self, message):
        user = (message.get('from') or {}).get('id')
        chat = message.get('chat') or {}
        if user is None or user not in self.admins:
            return False
        if str(chat.get('id')) == self.chat_id:
            return True
        return chat.get('type') == 'private' and chat.get('id') == user

    def ignore(self, message):
        user = (message.get('from') or {}).get('id')
        chat = (message.get('chat') or {}).get('id')
        now = self.clock()
        if now - self.ignored.get((user, chat), 0) >= IGNORED_LOG_SECONDS:
            self.ignored[(user, chat)] = now
            log(f'ignored: user {user} in chat {chat} is not an admin here')
        if len(self.ignored) > 5000:
            self.ignored = {key: at for key, at in self.ignored.items() if now - at < IGNORED_LOG_SECONDS}

    def process(self, update):
        message = update.get('message')
        if not message:
            return
        chat = message.get('chat') or {}
        if message.get('migrate_to_chat_id') and str(chat.get('id')) == self.chat_id:
            new_id = message['migrate_to_chat_id']
            log(f'the group became a supergroup: set SUPPORT_TELEGRAM_CHAT_ID={new_id}')
            try:
                self.send(new_id, f'Группа стала супергруппой, её новый id <code>{new_id}</code>. '
                                  'Поменяй SUPPORT_TELEGRAM_CHAT_ID в /etc/wardrobe-ai.env и перезапусти wardrobe-ai и wardrobe-tgbot.')
            except TelegramError as exc:
                log(f'migration notice failed: {exc}')
            return
        if not self.authorised(message):
            self.ignore(message)
            return
        text = (message.get('text') or '').strip()
        if not text:
            return
        key = (chat.get('id'), message['from']['id'])
        now = self.clock()
        parsed = parse_command(text, self.username) if text.startswith('/') else None
        if text.startswith('/'):
            if parsed is None:
                return  # Another bot's command.
            command, arguments = parsed
            waiting = self.pending.pop(key, None)
            if command == 'cancel':
                reply = 'Отменил.' if waiting else 'Нечего отменять.'
            else:
                handler = self.commands.get(command)
                reply = handler(arguments, message) if handler else 'Не знаю такой команды. Список — /help'
        elif self.pending.get(key, 0) >= now:
            del self.pending[key]
            reply = self.new_user(text, message)
        else:
            self.pending.pop(key, None)
            return
        if reply:
            self.send(chat.get('id'), reply)

    # Commands.

    def cmd_help(self, arguments, message):
        return HELP

    def cmd_cancel(self, arguments, message):
        return 'Нечего отменять.'

    def cmd_new_user(self, arguments, message):
        if arguments.strip():
            return self.new_user(arguments, message)
        chat = message['chat']['id']
        self.pending[(chat, message['from']['id'])] = self.clock() + NAME_WAIT_SECONDS
        # A forced reply reaches the bot even with group privacy on: the answer is a reply to this message.
        self.telegram.call('sendMessage', {'chat_id': chat, 'text': 'Имя и фамилия?',
                                           'reply_parameters': {'message_id': message.get('message_id'), 'allow_sending_without_reply': True},
                                           'reply_markup': {'force_reply': True, 'selective': True, 'input_field_placeholder': 'Маша Иванова'}})
        return None

    def new_user(self, text, message):
        name = clean_name(text)
        if not name:
            return 'Напиши имя и фамилию: <code>/new_user Маша Иванова</code>'
        base = login_base(name)
        if len(base) < 3:
            return f'Не получается сделать логин из «{esc(name)}». Напиши имя и фамилию буквами.'
        now = self.clock()
        key = name.casefold()
        recent = self.state.recent_user(key, now - DOUBLE_TAP_SECONDS)
        if recent:
            return (f'Аккаунт для «{esc(name)}» уже заведён только что: <code>{esc(recent)}</code>. '
                    'Второй не создаю — логин и пароль в сообщении выше.')
        password = new_password()
        display = name.split()[0][:64]
        login = None
        for number in range(1, 100):
            candidate = base if number == 1 else f'{base}{number}'
            if accounts.profile(candidate) is not None:
                continue
            try:
                login = accounts.create(candidate, password, display)
                break
            except Exception as exc:
                if getattr(exc, 'status_code', None) == 409:
                    continue
                log(f'new_user: account not created: {type(exc).__name__}: {getattr(exc, "detail", exc)}')
                return f'Не удалось завести аккаунт: {esc(getattr(exc, "detail", type(exc).__name__))}'
        if login is None:
            return f'Все логины от <code>{esc(base)}</code> до <code>{esc(base)}99</code> заняты.'
        self.state.remember_user(key, login, now)
        tag = sender_tag(message)
        log(f'new_user: {login} by {tag}')
        try:
            grant, _ = grants.give(login, grants.DEFAULT_CREDITS, grants.DEFAULT_DAYS, note=f'{name} · {tag}', granted_by=tag)
        except Exception as exc:
            log(f'new_user: grant failed for {login}: {type(exc).__name__}')
            grant = None
        chat = message['chat']['id']
        if grant is None:
            self.send(chat, f'Аккаунт заведён, но грант НЕ выдан — повтори: <code>/grant {esc(login)}</code>\n'
                            f'Логин: <code>{esc(login)}</code>\nПароль: <code>{esc(password)}</code>\n'
                            'Пароль больше нигде не хранится. Передай его и удали это сообщение.')
            return None
        until = ddmmyyyy(grants.period(grant)[1])
        credits, days = grant['credits'], grant['period_days']
        handout = (f'Привет! Это TryLook — закрытая бета.\n'
                   f'1. Установи Expo Go из App Store.\n'
                   f'2. Открой на iPhone ссылку {self.expo_link} (или наведи камеру на QR).\n'
                   f'3. Войди: логин {login}, пароль {password}\n'
                   f'У тебя {credits} примерок на {days} дней, до {until}. '
                   f'Вопросы и «ещё примерок» — кнопка «Поддержка» в приложении.')
        self.send(chat, f'<b>Новый аккаунт: {esc(name)}</b>\n'
                        f'Логин: <code>{esc(login)}</code>\n'
                        f'Пароль: <code>{esc(password)}</code>\n'
                        f'Подписка: {credits} примерок на {days} дней, до {until}; дальше продлевается сама, пока не /revoke.\n\n'
                        f'Переслать человеку (нажми — скопируется):\n<pre>{esc(handout)}</pre>\n\n'
                        'Пароль больше нигде не хранится. Передай его и удали это сообщение.')
        picture = self.qr(self.expo_link) if self.qr else None
        if picture:
            try:
                self.telegram.call('sendPhoto', {'chat_id': chat, 'caption': 'QR для Expo Go: открыть камерой iPhone.'},
                                   files={'photo': ('expo-go.png', picture, 'image/png')})
            except TelegramError as exc:
                log(f'QR not sent: {exc}')
        return None

    def _login_argument(self, arguments, usage):
        parts = arguments.split()
        if not parts:
            return None, parts, f'Укажи логин: <code>{usage}</code>'
        login = accounts.normalise_login(parts[0])
        if accounts.profile(login) is None:
            return None, parts, f'Аккаунта «{esc(login)}» нет. Новый — <code>/new_user Имя Фамилия</code>'
        return login, parts, None

    def _grant_reply(self, action, login, grant):
        note = f' Заметка: {esc(grant["note"])}' if grant['note'] else ''
        return (f'{action}: <code>{esc(login)}</code> — {grant["credits"]} примерок на {grant["period_days"]} дн., '
                f'с {esc(manage.when(grant["started_at"]))}.{note}\nСейчас: {esc(manage._plan_line(login))}')

    def cmd_grant(self, arguments, message):
        login, parts, error = self._login_argument(arguments, '/grant логин [примерок] [дней]')
        if error:
            return error
        try:
            credits = int(parts[1]) if len(parts) > 1 else grants.DEFAULT_CREDITS
            days = int(parts[2]) if len(parts) > 2 else grants.DEFAULT_DAYS
            grant, created = grants.give(login, credits, days, granted_by=sender_tag(message))
        except ValueError as exc:
            return f'Неверное значение: {esc(exc)}. Пример: <code>/grant masha.ivanova 25 30</code>'
        log(f'grant: {login} {grant["credits"]}/{grant["period_days"]} by {sender_tag(message)}')
        return self._grant_reply('Грант выдан' if created else 'Грант изменён, период тот же', login, grant)

    def cmd_restart_grant(self, arguments, message):
        login, parts, error = self._login_argument(arguments, '/restart_grant логин')
        if error:
            return error
        current = next((grant for grant in grants.listing() if grant['login'] == login), None)
        if current is None:
            return f'У <code>{esc(login)}</code> нет действующего гранта. Выдать: <code>/grant {esc(login)}</code>'
        grant, _ = grants.give(login, current['credits'], current['period_days'], granted_by=sender_tag(message), restart=True)
        log(f'restart_grant: {login} by {sender_tag(message)}')
        return self._grant_reply('Период начат заново', login, grant)

    def cmd_revoke(self, arguments, message):
        parts = arguments.split()
        if not parts:
            return 'Укажи логин: <code>/revoke логин</code>'
        login = accounts.normalise_login(parts[0])
        if grants.revoke(login):
            log(f'revoke: {login} by {sender_tag(message)}')
            return f'Грант отозван: <code>{esc(login)}</code>. Теперь у аккаунта обычный суточный лимит.'
        return f'У «{esc(login)}» нет действующего гранта.'

    def cmd_users(self, arguments, message):
        users = beta_users(self.clock())
        if not users:
            return 'Аккаунтов пока нет.'
        pages = max(1, -(-len(users) // PAGE_SIZE))
        try:
            page = min(max(1, int(arguments.split()[0])), pages) if arguments.split() else 1
        except ValueError:
            page = 1
        lines = [f'<b>Бета: {len(users)} {plural(len(users), "аккаунт", "аккаунта", "аккаунтов")}</b>'
                 + (f' · стр. {page}/{pages}' if pages > 1 else '')]
        for user in users[(page - 1) * PAGE_SIZE: page * PAGE_SIZE]:
            name = f' · {esc(user["name"])}' if user['name'] else ''
            lines.append(f'<code>{esc(user["login"])}</code>{name} · {esc(user["status"])}')
            lines.append(f'    {esc(plan_words(user["plan"]))} · последняя примерка {ddmm(user["last"])}')
        if page < pages:
            lines.append(f'Дальше: /users {page + 1}')
        return '\n'.join(lines)

    def window(self, kind):
        now = self.clock()
        if kind == 'today':
            start = local(now).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
            return start, now, 'сегодня'
        if kind == 'month':
            return now - 30 * 86400, now, '30 дней'
        return now - 7 * 86400, now, '7 дней'

    def cmd_stats(self, arguments, message):
        kind = (arguments.split() or ['week'])[0].lower()
        aliases = {'today': 'today', 'день': 'today', 'сегодня': 'today', 'week': 'week', 'неделя': 'week',
                   'month': 'month', 'месяц': 'month'}
        if kind not in aliases:
            return 'Период: <code>/stats today</code>, <code>/stats week</code> или <code>/stats month</code>.'
        start, end, title = self.window(aliases[kind])
        data = collect_stats(start, end, self.journal)
        return '\n'.join([f'<b>Статистика за {title}</b> ({hhmm(start)} — {hhmm(end)} МСК)', *map(esc, stats_lines(data))])

    def cmd_support(self, arguments, message):
        try:
            limit = int(arguments.split()[0]) if arguments.split() else SUPPORT_DEFAULT
        except ValueError:
            limit = SUPPORT_DEFAULT
        limit = min(max(1, limit), SUPPORT_MAX)
        rows = support.listing(limit=limit)
        if not rows:
            return 'Сообщений в поддержку нет.'
        lines = [f'<b>Поддержка: последние {len(rows)}</b>']
        for record in rows:
            kind = f' · <b>{esc(support.KINDS[record["kind"]])}</b>' if record.get('kind') in support.KINDS else ''
            pictures = f' · скриншотов: {len(record["images"])}' if record['images'] else ''
            forwarded = manage.FORWARDED.get(record['forwarded'], record['forwarded'])
            lines.append(f'{hhmm(record["created_at"])} · <code>{esc(record["login"])}</code>{kind} · '
                         f'экран «{esc(record["screen"] or "—")}»{pictures} · {esc(forwarded)}')
            lines.append(f'    {esc(short(record["text"]) or "(без текста)")}')
        return '\n'.join(lines)

    def cmd_resend(self, arguments, message):
        now = self.clock()
        rows = support.listing(limit=50, forwarded=('failed', 'pending', 'off'))
        # A message seconds old may be on its way right now: it is not sent twice.
        rows = [record for record in rows if record['forwarded'] != 'pending' or record['created_at'] < now - 120]
        if not rows:
            return 'Пересылать нечего: всё ушло.'
        sent, failed = 0, []
        for record in reversed(rows):
            if support.forward(record['id']) == 'sent':
                sent += 1
            else:
                failed.append(record['id'])
        reply = f'Переслано: {sent} из {len(rows)}.'
        if failed:
            reply += ' Не ушло: ' + ', '.join(f'<code>{esc(item)}</code>' for item in failed[:10])
        return reply

    # Scheduled work.

    def tick(self):
        now = self.clock()
        try:
            self.maybe_digest(now)
        except Exception as exc:
            log(f'digest failed: {type(exc).__name__}: {exc}')
        if now - self.last_alert_check >= ALERT_EVERY:
            self.last_alert_check = now
            try:
                self.check_alerts(now)
            except Exception as exc:
                log(f'alerts failed: {type(exc).__name__}: {exc}')

    def digest_text(self, now):
        today = local(now).replace(hour=0, minute=0, second=0, microsecond=0)
        yesterday = today - datetime.timedelta(days=1)
        data = collect_stats(yesterday.timestamp(), today.timestamp(), self.journal)
        lines = [f'<b>TryLook · итоги за {yesterday.strftime("%d.%m")}</b>', *map(esc, stats_lines(data))]
        requests = pending_requests(now - 86400, now)
        if requests:
            lines.append(f'<b>Запросы примерок ({len(requests)})</b> — нажми, чтобы скопировать:')
            for request in requests[:15]:
                lines.append(f'<code>/grant {esc(request["login"])}</code> — {esc(plan_words(request["plan"]))}')
        else:
            lines.append('Запросов примерок нет.')
        return '\n'.join(lines)

    def maybe_digest(self, now):
        moment = local(now)
        today = moment.date().isoformat()
        if moment.hour < DIGEST_HOUR or self.state.get('digest_day') == today:
            return False
        self.send_group(self.digest_text(now))
        self.state.set('digest_day', today)
        log(f'digest sent for {today}')
        return True

    def collect_alerts(self, now):
        problems = {}
        db = read_only(quota_path())
        if db is not None:
            try:
                if 'tryon_jobs' in _tables(db):
                    broke = db.execute("SELECT COUNT(*) FROM tryon_jobs WHERE day>=? AND status='failed' AND updated>=? "
                                       'AND result LIKE ?', (utc_day(now - ALERT_WINDOW - 86400), now - ALERT_WINDOW,
                                                             f'%{BALANCE_ERROR}%')).fetchone()[0]
                    if broke:
                        problems['fal:balance'] = (f'fal.ai: закончился баланс — {broke} {plural(broke, "примерка упала", "примерки упали", "примерок упало")} '
                                                   'за 10 минут. Пополни баланс fal.ai.')
                    rows = db.execute("SELECT status, updated FROM tryon_jobs WHERE day>=? AND status IN ('succeeded','failed') "
                                      'ORDER BY updated DESC LIMIT ?', (utc_day(now - 7 * 86400), FAILURE_SAMPLE)).fetchall()
                    failed = sum(1 for status, _ in rows if status == 'failed')
                    # Only while it is happening: an old bad run does not ring every hour.
                    if len(rows) == FAILURE_SAMPLE and failed * 2 > FAILURE_SAMPLE and rows[0][1] >= now - ALERT_REPEAT:
                        problems['tryon:failures'] = f'Примерки падают: {failed} из последних {FAILURE_SAMPLE} с ошибкой.'
            finally:
                db.close()
        lines = self.journal(now - ALERT_WINDOW, now, 'error=fal ') if self.journal else None
        if lines:
            money = [line for line in lines if '(402)' in line or '(403)' in line]
            if money and 'fal:balance' not in problems:
                problems['fal:balance'] = f'fal.ai отказал по балансу или ключу (402/403): {len(money)} раз за 10 минут.'
        if self.alive and not self.alive():
            # One more try: a deploy restarts the server for a few seconds.
            self.sleep(15)
            if not self.alive():
                problems['server'] = 'Сервер примерок не отвечает (127.0.0.1:8000).'
        return problems

    def check_alerts(self, now):
        problems = self.collect_alerts(now)
        for key, text in sorted(problems.items()):
            if self.state.alert_due(key, now):
                self.send_group(f'<b>Тревога.</b> {esc(text)}')
                self.state.alert_sent(key, now)
                log(f'alert sent: {key}')
        if 'server' not in problems and self.state.alert_active('server'):
            self.send_group('Сервер примерок снова отвечает.')
            self.state.alert_clear('server')
        return problems


def run(bot):
    bot.introduce()
    failures = 0
    while True:
        bot.tick()
        try:
            bot.poll()
            failures = 0
        except TelegramError as exc:
            failures += 1
            # 409: another getUpdates or a webhook on the same bot.
            log(f'poll failed: {exc}')
            bot.sleep(30 if exc.status == 409 else min(60, 2 ** failures))
        except Exception as exc:
            failures += 1
            log(f'poll failed: {type(exc).__name__}')
            bot.sleep(min(60, 2 ** failures))


def main():
    # Under systemd the variables are already set; a manual run as root reads the file and becomes the server's user.
    manage.load_env(manage.ENV_FILE)
    manage.drop_privileges()
    settings = support.telegram_settings()
    if settings is None:
        log('SUPPORT_TELEGRAM_BOT_TOKEN and SUPPORT_TELEGRAM_CHAT_ID are not set: nothing to do')
        time.sleep(3600)
        return 1
    token, chat, api = settings
    admins = admin_ids()
    if not admins:
        log('ADMIN_TELEGRAM_IDS is empty: commands are ignored, only the digest and alerts work')
    bot = Bot(Telegram(token, api), chat, admins, State())
    log(f'started: chat {chat}, {len(admins)} admin(s)')
    run(bot)
    return 0


if __name__ == '__main__':
    sys.exit(main())
