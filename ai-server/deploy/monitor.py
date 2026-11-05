#!/usr/bin/env python3
"""Watches the production host and writes to the owner when something is wrong. Standard library only.

Run by wardrobe-monitor.timer every 10 minutes. Settings come from the environment (monitor.env.example); state
(when each problem was last reported) lives in MONITOR_STATE. One letter per problem per 6 hours, and one when it clears.
A letter that could not be sent is tried again on the next run. Letters never carry journal text, only counts.
"""
import json
import os
import shutil
import smtplib
import socket
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import urlparse

REPEAT_SECONDS = 6 * 3600
DISK_MIN_FREE = 15.0
MEMORY_MIN_AVAILABLE_MB = 150
SWAP_MAX_USED = 90.0
PRESSURE_MAX_FULL_AVG300 = 10.0
CERT_MIN_DAYS = 14
FAL_FAILURES_MIN = 3
FAL_MIN_USD = 5.0
SERVICES = ('wardrobe-ai', 'nginx')
JOURNAL_WINDOW = '15 min ago'


def _run(command):
    return subprocess.run(command, capture_output=True, text=True, timeout=30)


def check_disk(path='/', usage=shutil.disk_usage):
    disk = usage(path)
    free = 100.0 * disk.free / disk.total
    return {'disk': f'Свободно {free:.1f}% диска {path} (порог {DISK_MIN_FREE:.0f}%).'} if free < DISK_MIN_FREE else {}


def check_memory(meminfo='/proc/meminfo', pressure='/proc/pressure/memory'):
    values = {}
    for line in Path(meminfo).read_text().splitlines():
        name, _, rest = line.partition(':')
        values[name] = int(rest.split()[0])
    problems = {}
    available = values['MemAvailable'] // 1024
    swap_total = values.get('SwapTotal', 0)
    swap_used = 100.0 * (swap_total - values.get('SwapFree', 0)) / swap_total if swap_total else 0.0
    # Swap being full matters when memory is short too: a tiny host parks idle pages there all the time.
    if available < MEMORY_MIN_AVAILABLE_MB:
        problems['memory'] = f'Доступно {available} МБ памяти (порог {MEMORY_MIN_AVAILABLE_MB}), своп занят на {swap_used:.0f}%.'
    if swap_used > SWAP_MAX_USED:
        problems['swap'] = f'Своп занят на {swap_used:.0f}% (порог {SWAP_MAX_USED:.0f}%).'
    try:
        for line in Path(pressure).read_text().splitlines():
            if line.startswith('full'):
                average = float(dict(part.split('=') for part in line.split()[1:])['avg300'])
                if average > PRESSURE_MAX_FULL_AVG300:
                    problems['pressure'] = f'Процессы ждут память {average:.1f}% времени за 5 минут (порог {PRESSURE_MAX_FULL_AVG300:.0f}%).'
    except OSError:
        pass  # A kernel without PSI.
    return problems


def check_services(run=_run):
    problems = {}
    for service in SERVICES:
        state = run(['systemctl', 'is-active', service]).stdout.strip() or 'unknown'
        if state != 'active':
            problems[f'service:{service}'] = f'Сервис {service}: {state}.'
    return problems


def check_api(url, opener=urllib.request.urlopen):
    """Any answer below 500 means nginx and the app are up: /auth/* and friends refuse an anonymous call with 4xx."""
    if not url:
        return {'config:url': 'Не задан MONITOR_URL: публичный API и сертификат не проверяются.'}
    try:
        with opener(urllib.request.Request(url, headers={'User-Agent': 'wardrobe-monitor'}), timeout=20) as response:
            status = response.status
    except urllib.error.HTTPError as exc:
        status = exc.code
    except (OSError, ValueError) as exc:
        return {'api': f'Публичный API не отвечает: {type(exc).__name__}.'}
    return {'api': f'Публичный API ответил {status}.'} if status >= 500 else {}


def certificate_days(host, port=443):
    context = ssl.create_default_context()
    with socket.create_connection((host, port), timeout=15) as raw, context.wrap_socket(raw, server_hostname=host) as wrapped:
        return (ssl.cert_time_to_seconds(wrapped.getpeercert()['notAfter']) - time.time()) / 86400


def check_certificate(url, days_left=certificate_days):
    parsed = urlparse(url or '')
    if parsed.scheme != 'https' or not parsed.hostname:
        return {}
    try:
        days = days_left(parsed.hostname, parsed.port or 443)
    except (OSError, ValueError, KeyError) as exc:
        return {'certificate': f'Сертификат {parsed.hostname} не проверить: {type(exc).__name__}.'}
    return {'certificate': f'Сертификат {parsed.hostname} истекает через {days:.0f} дн.'} if days < CERT_MIN_DAYS else {}


def journal_lines(run=_run):
    return run(['journalctl', '-u', 'wardrobe-ai', '--since', JOURNAL_WINDOW, '--no-pager', '-o', 'cat', '--grep', 'error=fal ']).stdout.splitlines()


def check_fal_journal(lines):
    """fal_tryon's failures as the try-on timing line logs them: "error=fal submit failed (403)"."""
    # A safety filter's refusal is about the photo, not the service.
    failures = [line for line in lines if 'error=fal ' in line and 'error=fal safety filter' not in line]
    money = [line for line in failures if '(402)' in line or '(403)' in line]
    problems = {}
    if money:
        problems['fal:balance'] = f'fal.ai отказал по балансу или доступу (402/403): {len(money)} раз за 15 минут. Проверь баланс и ключ.'
    if len(failures) - len(money) >= FAL_FAILURES_MIN:
        problems['fal:failures'] = f'Сбои генерации fal.ai: {len(failures) - len(money)} за 15 минут.'
    return problems


def check_fal_balance(admin_key, opener=urllib.request.urlopen, minimum=None):
    """GET api.fal.ai/v1/account/billing?expand=credits, which takes an admin-scoped key. Without one, the journal is all there is."""
    if not admin_key:
        return {}
    minimum = FAL_MIN_USD if minimum is None else minimum
    request = urllib.request.Request('https://api.fal.ai/v1/account/billing?expand=credits', headers={'Authorization': f'Key {admin_key}'})
    try:
        with opener(request, timeout=20) as response:
            balance = float(json.load(response)['credits']['current_balance'])
    except (OSError, ValueError, KeyError, TypeError) as exc:
        return {'fal:balance-check': f'Баланс fal.ai не прочитать: {type(exc).__name__}.'}
    return {'fal:low-balance': f'На балансе fal.ai ${balance:.2f} (порог ${minimum:.2f}).'} if balance < minimum else {}


def load_state(path):
    try:
        state = json.loads(Path(path).read_text())
        return state if isinstance(state, dict) else {}
    except (OSError, ValueError):
        return {}


def save_state(path, state):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(state))
    os.replace(temporary, path)


def letters(problems, state, now):
    """(what to send, the next state). State: {problem: {"sent": time of the last letter}}; only sent letters count, see commit()."""
    alerts = {key: text for key, text in problems.items() if key not in state or now - state[key].get('sent', 0) >= REPEAT_SECONDS}
    recovered = [key for key in state if key not in problems]
    return alerts, recovered


def send(subject, body, env=os.environ, smtp=None):
    host = env.get('MONITOR_SMTP_HOST', '')
    recipient = env.get('MONITOR_TO', '')
    if not host or not recipient:
        raise RuntimeError('MONITOR_SMTP_HOST and MONITOR_TO are required')
    message = EmailMessage()
    message['Subject'], message['To'] = subject, recipient
    message['From'] = env.get('MONITOR_SMTP_FROM') or env.get('MONITOR_SMTP_USER') or recipient
    message.set_content(body)
    port = int(env.get('MONITOR_SMTP_PORT', '587'))
    if smtp is None:
        smtp = smtplib.SMTP_SSL if port == 465 else smtplib.SMTP
    with smtp(host, port, timeout=30) as server:
        if port != 465:
            server.starttls(context=ssl.create_default_context())
        if env.get('MONITOR_SMTP_USER'):
            server.login(env['MONITOR_SMTP_USER'], env.get('MONITOR_SMTP_PASSWORD', ''))
        server.send_message(message)


def collect(env=os.environ):
    url = env.get('MONITOR_URL', '')
    problems = {}
    for name, check in (('disk', check_disk), ('memory', check_memory), ('services', check_services),
                        ('api', lambda: check_api(url)), ('certificate', lambda: check_certificate(url)),
                        ('fal', lambda: check_fal_journal(journal_lines())),
                        ('fal balance', lambda: check_fal_balance(env.get('MONITOR_FAL_ADMIN_KEY', '')))):
        try:
            problems.update(check())
        except Exception as exc:
            # A check that breaks is a problem of its own; its message may hold paths, so only the type goes out.
            problems[f'check:{name}'] = f'Проверка «{name}» не сработала: {type(exc).__name__}.'
    return problems


def run_once(problems, state_path, now, sender, hostname='wardrobe'):
    """Sends what is due and remembers only what went out. Returns the number of letters that failed."""
    state = load_state(state_path)
    alerts, recovered = letters(problems, state, now)
    failed = 0
    if alerts:
        try:
            sender(f'[{hostname}] Проблема: ' + ', '.join(sorted(alerts)), '\n'.join(alerts[key] for key in sorted(alerts)))
            for key in alerts:
                state[key] = {'sent': now}
        except Exception as exc:
            print(f'Alert not sent: {type(exc).__name__}', file=sys.stderr, flush=True)
            failed += 1
    if recovered:
        try:
            sender(f'[{hostname}] Восстановлено: ' + ', '.join(sorted(recovered)), 'Больше не наблюдается:\n' + '\n'.join(sorted(recovered)))
            for key in recovered:
                del state[key]
        except Exception as exc:
            print(f'Recovery note not sent: {type(exc).__name__}', file=sys.stderr, flush=True)
            failed += 1
    save_state(state_path, state)
    return failed


def main():
    state_path = os.environ.get('MONITOR_STATE', '/var/lib/wardrobe-monitor/state.json')
    problems = collect()
    print(f'{len(problems)} problem(s): ' + ', '.join(sorted(problems)), flush=True)
    return 1 if run_once(problems, state_path, time.time(), send, socket.gethostname()) else 0


if __name__ == '__main__':
    sys.exit(main())
