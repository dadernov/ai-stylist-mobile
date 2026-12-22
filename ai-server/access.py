"""Кто имеет право запускать платную генерацию.

Эндпоинты примерки тратят деньги владельца: каждый вызов — списанный кредит
генерацию. До сих пор они не проверяли вызывающего вообще, и любой, кто узнал
адрес, мог выжечь баланс. Ограничение nginx по IP — это замедлитель, а не
защита: адреса меняются.

Здесь проверяются токен сборки и сессия аккаунта. Токен сборки публичный,
сам по себе он не разрешает платные операции. jobs.py атомарно резервирует
личный и общий суточный бюджет перед запуском каждой уникальной примерки.
"""
import hmac
import os
import sqlite3
import threading
import time
from pathlib import Path

from fastapi import Header, HTTPException

import accounts

_DB_LOCK = threading.Lock()
_connection = None


def configured_tokens():
    raw = os.getenv("AI_CLIENT_TOKENS", "")
    return [token.strip() for token in raw.split(",") if token.strip()]


def daily_quota():
    try:
        return int(os.getenv("AI_DEVICE_DAILY_QUOTA", "20"))
    except ValueError:
        return 20


def _env_credits(name, legacy_name, legacy_default):
    """A daily budget in credits.

    Budgets used to be counted in provider calls, each worth four credits, and
    the deployed configuration still says so. Without the new variable the old
    value is converted at the price those calls had, so the money ceiling stays
    exactly where it was.
    """
    raw = os.getenv(name, '').strip()
    if raw:
        try:
            return int(raw)
        except ValueError:
            pass
    try:
        legacy = int(os.getenv(legacy_name, str(legacy_default)))
    except ValueError:
        legacy = legacy_default
    return legacy * 4 if legacy >= 0 else legacy


def daily_credits():
    """Credits one account may spend per day; negative means unlimited."""
    return _env_credits('AI_DAILY_CREDITS', 'AI_DEVICE_DAILY_QUOTA', 20)


def global_daily_credits():
    """Credits the whole service may spend per day: the ceiling on the bill."""
    return max(0, _env_credits('AI_GLOBAL_DAILY_CREDITS', 'AI_GLOBAL_DAILY_QUOTA', 200))


def _database():
    global _connection
    if _connection is None:
        path = Path(os.getenv("AI_QUOTA_DB", Path(__file__).parent / "quota.sqlite3"))
        path.parent.mkdir(parents=True, exist_ok=True)
        _connection = sqlite3.connect(str(path), check_same_thread=False)
        _connection.execute("CREATE TABLE IF NOT EXISTS usage (device TEXT, day TEXT, spent INTEGER, PRIMARY KEY (device, day))")
        _connection.commit()
    return _connection


def reset_state_for_tests():
    global _connection
    with _DB_LOCK:
        if _connection is not None:
            _connection.close()
        _connection = None
    reset_throttle_for_tests()


def _today():
    return time.strftime("%Y-%m-%d", time.gmtime())


def spent_today(device: str):
    with _DB_LOCK:
        row = _database().execute("SELECT spent FROM usage WHERE device = ? AND day = ?", (device, _today())).fetchone()
    return row[0] if row else 0


def charge(device: str, cost: int = 1):
    """Записывает потраченное. Вызывается после успешной генерации."""
    with _DB_LOCK:
        database = _database()
        database.execute(
            "INSERT INTO usage (device, day, spent) VALUES (?, ?, ?) "
            "ON CONFLICT(device, day) DO UPDATE SET spent = spent + excluded.spent",
            (device, _today(), cost)
        )
        database.commit()


_RATE_LOCK = threading.Lock()
_rate_windows: dict[tuple[str, str], list[float]] = {}


def throttle(login: str, action: str, limit: int, window_seconds: int = 60, message: str = "Слишком много запросов подряд. Подожди минуту."):
    """Per-account sliding window. nginx limits by IP are only a coarse net:
    a mobile carrier puts thousands of people behind one address."""
    now = time.time()
    with _RATE_LOCK:
        stamps = [stamp for stamp in _rate_windows.get((login, action), []) if now - stamp < window_seconds]
        if len(stamps) >= limit:
            _rate_windows[(login, action)] = stamps
            raise HTTPException(429, message)
        stamps.append(now)
        _rate_windows[(login, action)] = stamps
        if len(_rate_windows) > 5000:
            for key in [key for key, values in _rate_windows.items() if not values or now - values[-1] >= window_seconds]:
                _rate_windows.pop(key, None)


def reset_throttle_for_tests():
    with _RATE_LOCK:
        _rate_windows.clear()


def token_is_known(presented: str):
    known = configured_tokens()
    # Сравнение постоянного времени: иначе по скорости ответа можно подобрать
    # токен посимвольно. Сравниваются байты, а не строки: compare_digest
    # отказывается работать со строкой, где есть не-ASCII, и подставленный
    # кем-то заголовок с кириллицей ронял бы запрос с 500 вместо честного 401.
    presented_bytes = presented.encode("utf-8", "surrogatepass")
    return any(hmac.compare_digest(presented_bytes, token.encode("utf-8")) for token in known)


def require_app(authorization: str | None = Header(default=None)):
    """Пропускает запрос от известной сборки приложения.

    Этого достаточно для входа и регистрации: пользователя там ещё нет.
    """
    known = configured_tokens()
    if not known:
        # Закрыто по умолчанию: пустой список — это не «пускать всех», а
        # незавершённая настройка. Платный эндпоинт не должен открываться
        # из-за забытой переменной окружения.
        raise HTTPException(503, "Сервер не настроен: не задан AI_CLIENT_TOKENS.")
    presented = ""
    if authorization and authorization.lower().startswith("bearer "):
        presented = authorization[7:].strip()
    if not token_is_known(presented):
        raise HTTPException(401, "Нужен действующий токен приложения.")
    return True


def app_session(
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None)
):
    """A known build of the app, signed in or not: the login, or None before signing in.

    Only for what a signed-out person may do: ask support for a new password (POST /support, kind=password_reset).
    """
    require_app(authorization)
    return accounts.session_owner((x_session_token or "").strip() or None)


def require_account(
    authorization: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None)
):
    """Всё, что тратит ресурсы, требует вошедшего пользователя.

    Квота считается по аккаунту, а не по устройству: переустановка приложения
    больше не обнуляет израсходованное, а один человек не может умножить свою
    норму, переставив приложение.
    """
    require_app(authorization)
    login = accounts.session_owner((x_session_token or "").strip() or None)
    if not login:
        raise HTTPException(401, "Нужно войти в аккаунт.")

    # Authentication must also work after the generation budget is exhausted.
    # Paid jobs reserve their full cost atomically in jobs.start().
    return login
