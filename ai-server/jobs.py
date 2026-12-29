"""Durable, account-scoped idempotency and budget reservations for try-on jobs.

Budgets are counted in credits: a provider call takes TRYON_FAL_UNITS of them.
"""
import calendar
import datetime
import json
import os
import time
import zoneinfo

from fastapi import HTTPException

import access
import grants

_schema_connection = None


class LimitReached(HTTPException):
    """The account's own budget is spent: 429 with the plan, so the app can say until when."""

    def __init__(self, detail, plan):
        super().__init__(429, detail)
        self.plan = plan


def _local_date(seconds):
    """A date as the people of the beta read it (Moscow), for the server's own messages."""
    try:
        return datetime.datetime.fromtimestamp(seconds, zoneinfo.ZoneInfo('Europe/Moscow')).strftime('%d.%m.%Y')
    except Exception:
        return time.strftime('%d.%m.%Y', time.gmtime(seconds))


def _iso(seconds):
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(seconds))


def _plan(db, owner, now=None):
    """The account's budget: a beta grant per period (grants.py) or the daily default.

    Credits are the budget's units: a look takes TRYON_FAL_UNITS of them (1 today),
    a layered look twice that. A grant's period counts the account's try-on jobs
    started in it: a running job its reservation, a finished one what it cost.
    `credits` and `remaining` are None when the daily default is unlimited.
    """
    now = time.time() if now is None else now
    grant = grants.active(db, owner)
    if grant is not None:
        start, end = grants.period(grant, now)
        used = db.execute("SELECT COALESCE(SUM(CASE WHEN status='running' THEN reserved ELSE attempted END),0) "
                          "FROM tryon_jobs WHERE owner=? AND created>=? AND created<?", (owner, start, end)).fetchone()[0]
        return {'kind': 'beta', 'credits': grant['credits'], 'used': used, 'remaining': max(0, grant['credits'] - used),
                'renewsAt': _iso(end), 'periodDays': grant['period_days']}
    limit = access.daily_credits()
    row = db.execute('SELECT spent FROM usage WHERE device=? AND day=?', (owner, access._today())).fetchone()
    spent = row[0] if row else 0
    midnight = (int(now) // 86400 + 1) * 86400
    return {'kind': 'free', 'credits': limit if limit >= 0 else None, 'used': spent,
            'remaining': max(0, limit - spent) if limit >= 0 else None, 'renewsAt': _iso(midnight), 'periodDays': 1}


def plan(owner, now=None):
    with access._DB_LOCK:
        return _plan(_database(), owner, now)


def _database():
    global _schema_connection
    db = access._database()
    if _schema_connection is not db:
        db.execute("""CREATE TABLE IF NOT EXISTS tryon_jobs (
            owner TEXT NOT NULL, id TEXT NOT NULL, fingerprint TEXT NOT NULL,
            day TEXT NOT NULL, reserved INTEGER NOT NULL, attempted INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL, result TEXT, created REAL NOT NULL, updated REAL NOT NULL,
            PRIMARY KEY(owner, id))""")
        # Pose retries the service paid for itself, per day (app._retry_if_drifted).
        db.execute("CREATE TABLE IF NOT EXISTS drift_retries (day TEXT PRIMARY KEY, count INTEGER NOT NULL)")
        # Looks an editor's own filter refused, by the hash of the photo with its garments: the same look again starts at
        # the other editor (app._refusal_key). refused_photos blamed the photo alone; it lived for an hour on 2026-12-29.
        db.execute("DROP TABLE IF EXISTS refused_photos")
        db.execute("""CREATE TABLE IF NOT EXISTS refused_looks (
            owner TEXT NOT NULL, look TEXT NOT NULL, editor TEXT NOT NULL, at REAL NOT NULL, PRIMARY KEY(owner, look, editor))""")
        grants.ensure(db)
        db.commit()
        _schema_connection = db
    return db


def _get(db, owner, job_id):
    row = db.execute("SELECT fingerprint, status, result, created FROM tryon_jobs WHERE owner=? AND id=?",
                     (owner, job_id)).fetchone()
    if row is None:
        return None
    result = json.loads(row[2]) if row[2] else None
    if row[1] in ('succeeded', 'failed') and result is None:
        result = {'status': 'expired', 'error': 'Результат больше не хранится на сервере. Создай новую примерку.'}
    return {'fingerprint': row[0], 'status': row[1], 'result': result, 'created': row[3]}


def get(owner, job_id):
    with access._DB_LOCK:
        return _get(_database(), owner, job_id)


# Far above any look (two calls), low enough to catch a wrong TRYON_FAL_UNITS.
MAX_JOB_CREDITS = 20


def start(owner, job_id, fingerprint, cost):
    """Return (created, job). Reservation and idempotency are one transaction."""
    if not 1 <= cost <= MAX_JOB_CREDITS:
        raise ValueError('Invalid job cost')
    with access._DB_LOCK:
        db = _database()
        db.execute('BEGIN IMMEDIATE')
        try:
            existing = _get(db, owner, job_id)
            if existing:
                if existing['fingerprint'] != fingerprint:
                    raise HTTPException(409, 'Этот запрос уже относится к другой примерке.')
                db.commit()
                return False, existing
            day = access._today()
            # A beta grant replaces the daily default; the service-wide ceiling below applies to everyone.
            budget = _plan(db, owner)
            if budget['kind'] == 'beta':
                if budget['used'] + cost > budget['credits']:
                    renews = _local_date(calendar.timegm(time.strptime(budget['renewsAt'], '%Y-%m-%dT%H:%M:%SZ')))
                    raise LimitReached(f'Примерки на этот период закончились ({budget["used"]} из {budget["credits"]}). '
                                       f'Новые появятся {renews}.', budget)
            elif budget['credits'] is not None and budget['used'] + cost > budget['credits']:
                limit = budget['credits']
                raise LimitReached(f'Для этой примерки недостаточно дневного лимита ({limit}). Попробуй завтра.', budget)
            global_limit = access.global_daily_credits()
            total = db.execute('SELECT COALESCE(SUM(spent),0) FROM usage WHERE day=?', (day,)).fetchone()[0]
            if total + cost > global_limit:
                raise HTTPException(429, 'Дневной лимит сервиса исчерпан. Попробуй завтра.')
            # A look waits its turn instead of being refused (app._TryOnQueue runs
            # AI_MAX_ACTIVE_TRYONS at once); only a full queue or one person
            # holding several places turns a new one away.
            own = db.execute("SELECT COUNT(*) FROM tryon_jobs WHERE status='running' AND owner=?", (owner,)).fetchone()[0]
            per_user = max(1, int(os.getenv('AI_MAX_TRYONS_PER_USER', '3')))
            if own >= per_user:
                raise HTTPException(429, 'Слишком много примерок сразу. Дождись, пока одна из них закончится.')
            waiting = db.execute("SELECT COUNT(*) FROM tryon_jobs WHERE status='running'").fetchone()[0]
            if waiting >= max(1, int(os.getenv('AI_MAX_QUEUED_TRYONS', '40'))):
                raise HTTPException(429, 'Сейчас очень много примерок. Попробуй через пару минут.')
            db.execute('INSERT INTO usage(device,day,spent) VALUES(?,?,?) ON CONFLICT(device,day) DO UPDATE SET spent=spent+excluded.spent', (owner, day, cost))
            now = time.time()
            db.execute('INSERT INTO tryon_jobs(owner,id,fingerprint,day,reserved,status,created,updated) VALUES(?,?,?,?,?,?,?,?)',
                       (owner, job_id, fingerprint, day, cost, 'running', now, now))
            db.commit()
            return True, _get(db, owner, job_id)
        except BaseException:
            db.rollback()
            raise


def attempt(owner, job_id, credits=1):
    # Record before calling the provider: a timeout may still mean paid work.
    with access._DB_LOCK:
        db = _database()
        with db:
            changed = db.execute("UPDATE tryon_jobs SET attempted=attempted+?, updated=? WHERE owner=? AND id=? AND status='running' AND attempted+?<=reserved",
                                 (credits, time.time(), owner, job_id, credits)).rowcount
            if not changed:
                raise RuntimeError('Job has no reserved provider operation')


def refund_attempt(owner, job_id, credits=1):
    """The provider answered with a failure: the attempt no longer counts, and finish() gives its credits back."""
    with access._DB_LOCK:
        db = _database()
        with db:
            db.execute("UPDATE tryon_jobs SET attempted=MAX(0,attempted-?), updated=? WHERE owner=? AND id=? AND status='running'",
                       (credits, time.time(), owner, job_id))


def take_drift_retry(limit):
    """Count one pose retry against today's service-wide `limit`; False when the day's retries are used up."""
    if limit <= 0:
        return False
    with access._DB_LOCK:
        db = _database()
        with db:
            day = access._today()
            row = db.execute('SELECT count FROM drift_retries WHERE day=?', (day,)).fetchone()
            if row and row[0] >= limit:
                return False
            db.execute('INSERT INTO drift_retries(day,count) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET count=count+1', (day,))
    return True


def drift_retries_today():
    with access._DB_LOCK:
        row = _database().execute('SELECT count FROM drift_retries WHERE day=?', (access._today(),)).fetchone()
    return row[0] if row else 0


def remember_refusal(owner, look, editor):
    """`editor`'s filter refused this look (app._refusal_key). A refusal comes after the editor's whole work, 15 s on 2026-12-29."""
    with access._DB_LOCK:
        db = _database()
        with db:
            db.execute('INSERT OR REPLACE INTO refused_looks(owner,look,editor,at) VALUES(?,?,?,?)', (owner, look, editor, time.time()))


def was_refused(owner, look, editor, now=None):
    """Whether `editor` refused this look in the last REFUSAL_TTL_SECONDS; after that it is asked again."""
    now = time.time() if now is None else now
    with access._DB_LOCK:
        row = _database().execute('SELECT at FROM refused_looks WHERE owner=? AND look=? AND editor=?', (owner, look, editor)).fetchone()
    return row is not None and row[0] > now - REFUSAL_TTL_SECONDS


def progress(owner, job_id, payload):
    """Publish an intermediate state of a running job; finish() replaces it."""
    encoded = json.dumps({'status': 'processing', 'jobId': job_id, **payload}, ensure_ascii=False)
    with access._DB_LOCK:
        db = _database()
        with db:
            db.execute("UPDATE tryon_jobs SET result=?, updated=? WHERE owner=? AND id=? AND status='running'",
                       (encoded, time.time(), owner, job_id))


def finish(owner, job_id, result):
    encoded = json.dumps(result, ensure_ascii=False)
    with access._DB_LOCK:
        db = _database()
        with db:
            row = db.execute("SELECT day,reserved,attempted FROM tryon_jobs WHERE owner=? AND id=? AND status='running'", (owner, job_id)).fetchone()
            if row is None:
                return
            db.execute('UPDATE usage SET spent=MAX(0,spent-?) WHERE device=? AND day=?', (row[1] - row[2], owner, row[0]))
            # Retain idempotency tombstones; only large image payloads expire.
            db.execute("UPDATE tryon_jobs SET result=NULL WHERE status!='running' AND updated<?", (time.time() - 86400,))
            max_bytes = max(16 * 1024 * 1024, int(os.getenv('AI_JOB_RESULT_MAX_BYTES', str(256 * 1024 * 1024))))
            total = db.execute('SELECT COALESCE(SUM(length(CAST(result AS BLOB))),0) FROM tryon_jobs').fetchone()[0]
            for old_owner, old_id, size in db.execute('SELECT owner,id,length(CAST(result AS BLOB)) FROM tryon_jobs WHERE result IS NOT NULL ORDER BY updated').fetchall():
                if total + len(encoded.encode('utf-8')) <= max_bytes:
                    break
                db.execute('UPDATE tryon_jobs SET result=NULL WHERE owner=? AND id=?', (old_owner, old_id))
                total -= size
            db.execute('UPDATE tryon_jobs SET status=?,result=?,updated=? WHERE owner=? AND id=?',
                       ('succeeded' if result.get('outputUrl') else 'failed', encoded, time.time(), owner, job_id))


RESULT_TTL_SECONDS = 24 * 3600
TOMBSTONE_TTL_SECONDS = 90 * 86400
REFUSAL_TTL_SECONDS = 7 * 86400


def expire(now=None):
    """Enforce the retention promised in the privacy policy on a timer, not only
    when another job finishes: images after 24 h, job tombstones after 90 days."""
    now = time.time() if now is None else now
    with access._DB_LOCK:
        db = _database()
        with db:
            images = db.execute("UPDATE tryon_jobs SET result=NULL WHERE status!='running' AND result IS NOT NULL AND updated<?",
                                (now - RESULT_TTL_SECONDS,)).rowcount
            tombstones = db.execute("DELETE FROM tryon_jobs WHERE status!='running' AND updated<?",
                                    (now - TOMBSTONE_TTL_SECONDS,)).rowcount
            db.execute("DELETE FROM usage WHERE day<?", (time.strftime('%Y-%m-%d', time.gmtime(now - TOMBSTONE_TTL_SECONDS)),))
            db.execute("DELETE FROM drift_retries WHERE day<?", (time.strftime('%Y-%m-%d', time.gmtime(now - TOMBSTONE_TTL_SECONDS)),))
            db.execute("DELETE FROM refused_looks WHERE at<?", (now - REFUSAL_TTL_SECONDS,))
    return images, tombstones


def purge_owner(owner):
    """Account deletion: stored results and usage rows of this owner go away."""
    with access._DB_LOCK:
        db = _database()
        with db:
            db.execute("DELETE FROM tryon_jobs WHERE owner=?", (owner,))
            db.execute("DELETE FROM usage WHERE device=?", (owner,))
            db.execute("DELETE FROM grants WHERE login=?", (owner,))
            db.execute("DELETE FROM refused_looks WHERE owner=?", (owner,))


def recover_interrupted():
    """Single-worker startup: never silently replay an uncertain paid operation."""
    with access._DB_LOCK:
        db = _database()
        rows = db.execute("SELECT owner,id FROM tryon_jobs WHERE status='running'").fetchall()
    for owner, job_id in rows:
        finish(owner, job_id, {'status': 'failed', 'error': 'Сервер перезапустился во время примерки. Незавершённые шаги возвращены в лимит; создай новую примерку.'})
