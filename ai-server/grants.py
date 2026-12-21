"""Manual subscriptions of the closed beta: a grant of try-on credits per period.

A grant replaces the account's daily default (access.daily_credits) with
`credits` per `period_days`, the periods rolling from `started_at`: when one
ends the next starts with the full amount. Without an active grant the daily
default applies, as before. Grants are given, changed and revoked on the server
only (manage.py); there is no HTTP endpoint for them.

The table lives in the quota database next to the usage it limits, so the
budget check in jobs.start reads it inside its own transaction.
"""
import time

import access

DEFAULT_CREDITS = 25
DEFAULT_DAYS = 30
# Job rows, from which a period's spending is counted, are kept 90 days (jobs.expire).
MAX_DAYS = 90
MAX_CREDITS = 100000

SCHEMA = """CREATE TABLE IF NOT EXISTS grants (
    login TEXT PRIMARY KEY, credits INTEGER NOT NULL, period_days INTEGER NOT NULL,
    started_at REAL NOT NULL, note TEXT NOT NULL DEFAULT '', granted_by TEXT NOT NULL DEFAULT '',
    updated_at REAL NOT NULL, revoked_at REAL)"""

_FIELDS = 'login, credits, period_days, started_at, note, granted_by, updated_at, revoked_at'
_schema_connection = None


def ensure(db):
    db.execute(SCHEMA)


def _database():
    global _schema_connection
    db = access._database()
    if _schema_connection is not db:
        ensure(db)
        db.commit()
        _schema_connection = db
    return db


def _row(row):
    if row is None:
        return None
    keys = [key.strip() for key in _FIELDS.split(',')]
    return dict(zip(keys, row))


def active(db, login):
    """The account's grant unless revoked, or None. No lock: the caller holds access._DB_LOCK."""
    ensure(db)
    return _row(db.execute(f'SELECT {_FIELDS} FROM grants WHERE login=? AND revoked_at IS NULL', (login,)).fetchone())


def period(grant, now=None):
    """(start, end) of the grant's current period, in epoch seconds."""
    now = time.time() if now is None else now
    length = grant['period_days'] * 86400
    passed = max(0, int((now - grant['started_at']) // length))
    start = grant['started_at'] + passed * length
    return start, start + length


def validate(credits, days):
    if not 1 <= int(credits) <= MAX_CREDITS:
        raise ValueError(f'credits: от 1 до {MAX_CREDITS}')
    if not 1 <= int(days) <= MAX_DAYS:
        raise ValueError(f'days: от 1 до {MAX_DAYS}')


def give(login, credits=DEFAULT_CREDITS, days=DEFAULT_DAYS, note='', granted_by='', restart=False, now=None):
    """Create a grant, or change the active one. Returns (grant, created).

    Changing keeps the current period unless `restart`: raising the credits
    gives the difference right away, without waiting for the next period.
    """
    validate(credits, days)
    now = time.time() if now is None else now
    with access._DB_LOCK:
        db = _database()
        with db:
            current = active(db, login)
            if current is None:
                db.execute(f'INSERT OR REPLACE INTO grants ({_FIELDS}) VALUES (?,?,?,?,?,?,?,NULL)',
                           (login, int(credits), int(days), now, note or '', granted_by or '', now))
                created = True
            else:
                db.execute('UPDATE grants SET credits=?, period_days=?, started_at=?, note=?, granted_by=?, updated_at=? WHERE login=?',
                           (int(credits), int(days), now if restart else current['started_at'],
                            note if note else current['note'], granted_by or current['granted_by'], now, login))
                created = False
            return active(db, login), created


def revoke(login, now=None):
    """The account goes back to the daily default. True when a grant was active."""
    now = time.time() if now is None else now
    with access._DB_LOCK:
        db = _database()
        with db:
            return db.execute('UPDATE grants SET revoked_at=?, updated_at=? WHERE login=? AND revoked_at IS NULL',
                              (now, now, login)).rowcount > 0


def listing(include_revoked=False):
    with access._DB_LOCK:
        db = _database()
        where = '' if include_revoked else ' WHERE revoked_at IS NULL'
        return [_row(row) for row in db.execute(f'SELECT {_FIELDS} FROM grants{where} ORDER BY started_at').fetchall()]


def purge_owner(login):
    """Account deletion: its grant goes too."""
    with access._DB_LOCK:
        db = _database()
        with db:
            db.execute('DELETE FROM grants WHERE login=?', (login,))


def reset_state_for_tests():
    global _schema_connection
    _schema_connection = None
