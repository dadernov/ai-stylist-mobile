"""Управление закрытой бетой на сервере: подписки (гранты) и сообщения в поддержку.

Запуск на сервере (переменные берутся из того же файла, что у сервиса):

    sudo /opt/wardrobe/ai-server/.venv/bin/python /opt/wardrobe/ai-server/manage.py grant masha --credits 25 --days 30 --note "сестра"
    sudo ... manage.py grant masha --new            # завести аккаунт: пароль напечатается один раз
    sudo ... manage.py list                         # кто в бете, сколько потрачено, когда обновится
    sudo ... manage.py revoke masha                 # снова суточный лимит по умолчанию
    sudo ... manage.py password masha               # новый пароль (забыла старый): напечатается один раз
    sudo ... manage.py support list                 # последние сообщения
    sudo ... manage.py support show <id>            # одно сообщение целиком, пути к скриншотам
    sudo ... manage.py support resend               # переслать в Telegram то, что не ушло

Под root скрипт читает /etc/wardrobe-ai.env и сразу переходит на пользователя,
которому принадлежит каталог сервера: базы остаются его файлами.
"""
import argparse
import datetime
import getpass
import os
import secrets
import sys
import zoneinfo
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENV_FILE = '/etc/wardrobe-ai.env'
# No 0/O/o, 1/l/I: a password read aloud or retyped from a screenshot comes out right (the same as the bot's).
PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
PASSWORD_LENGTH = 12


def one_time_password():
    return ''.join(secrets.choice(PASSWORD_ALPHABET) for _ in range(PASSWORD_LENGTH))


def load_env(path):
    """KEY=VALUE lines of a systemd EnvironmentFile; what is already set wins."""
    try:
        lines = Path(path).read_text().splitlines()
    except OSError:
        return False
    for line in lines:
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in '"\'':
            value = value[1:-1]
        os.environ.setdefault(key, value)
    return True


def drop_privileges():
    """As root, become the owner of the server's folder, so the databases stay that user's files."""
    if os.geteuid() != 0:
        return
    stat = HERE.stat()
    if stat.st_uid == 0:
        return
    os.setgroups([])
    os.setgid(stat.st_gid)
    os.setuid(stat.st_uid)
    os.umask(0o077)


def when(seconds):
    if not seconds:
        return '—'
    try:
        moment = datetime.datetime.fromtimestamp(seconds, zoneinfo.ZoneInfo('Europe/Moscow'))
        return moment.strftime('%d.%m.%Y %H:%M') + ' МСК'
    except Exception:
        return datetime.datetime.utcfromtimestamp(seconds).strftime('%d.%m.%Y %H:%M') + ' UTC'


def day(seconds):
    return when(seconds).split(' ')[0]


def _plan_line(login):
    import jobs
    plan = jobs.plan(login)
    if plan['kind'] != 'beta':
        return 'гранта нет'
    renews = datetime.datetime.strptime(plan['renewsAt'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc).timestamp()
    return f'потрачено {plan["used"]} из {plan["credits"]}, осталось {plan["remaining"]}, обновится {when(renews)}'


def cmd_grant(args):
    import accounts
    import grants
    login = accounts.normalise_login(args.login)
    password = None
    if accounts.profile(login) is None:
        if not args.new:
            print(f'Аккаунта «{login}» нет. Проверь логин или добавь --new, чтобы завести его.')
            return 1
        password = args.password or secrets.token_urlsafe(9)
        try:
            accounts.create(login, password, args.name or '')
        except Exception as exc:
            print(f'Не удалось завести аккаунт: {getattr(exc, "detail", exc)}')
            return 1
    elif args.password:
        print('Аккаунт уже есть: пароль не меняю (--password нужен только вместе с новым аккаунтом).')
        return 1
    try:
        grant, created = grants.give(login, args.credits, args.days, args.note or '',
                                     args.by or os.getenv('SUDO_USER') or getpass.getuser(), restart=args.restart)
    except ValueError as exc:
        print(f'Неверное значение: {exc}')
        return 1
    if password:
        print(f'Аккаунт заведён. Логин: {login}  Пароль: {password}')
        print('Пароль больше нигде не хранится — передай его человеку сейчас.')
    action = 'Грант выдан' if created else ('Грант изменён, период начат заново' if args.restart else 'Грант изменён')
    print(f'{action}: {login} — {grant["credits"]} примерок на {grant["period_days"]} дн., с {when(grant["started_at"])}.'
          + (f' Заметка: {grant["note"]}' if grant['note'] else ''))
    print('Сейчас: ' + _plan_line(login))
    return 0


def cmd_list(args):
    import grants
    rows = grants.listing(include_revoked=args.all)
    if not rows:
        print('Грантов нет.' if not args.all else 'Грантов не было.')
        return 0
    for grant in rows:
        state = f'отозван {when(grant["revoked_at"])}' if grant['revoked_at'] else _plan_line(grant['login'])
        note = f' · {grant["note"]}' if grant['note'] else ''
        print(f'{grant["login"]}: {grant["credits"]} на {grant["period_days"]} дн. с {day(grant["started_at"])} — {state}'
              f'{note} (выдал {grant["granted_by"] or "—"})')
    print(f'Всего: {len(rows)}')
    return 0


def cmd_revoke(args):
    import accounts
    import grants
    login = accounts.normalise_login(args.login)
    if grants.revoke(login):
        print(f'Грант отозван: {login}. Теперь у аккаунта обычный суточный лимит.')
        return 0
    print(f'У «{login}» нет действующего гранта.')
    return 1


def cmd_password(args):
    """«Забыл пароль?» in the beta: the person writes to support, the owner runs this and hands over the new password."""
    import accounts
    login = accounts.normalise_login(args.login)
    if accounts.profile(login) is None:
        print(f'Аккаунта «{login}» нет. Проверь логин: manage.py list покажет тех, кто в бете.')
        return 1
    password = one_time_password()
    try:
        accounts.set_password(login, password)
    except Exception as exc:
        print(f'Не удалось сменить пароль: {getattr(exc, "detail", exc)}')
        return 1
    print(f'Новый пароль для {login}: {password}')
    print('Он больше нигде не хранится — передай его человеку сейчас. Старый пароль больше не работает,')
    print('все входы на устройствах закрыты: войти нужно заново с новым паролем.')
    return 0


def _short(text, limit=70):
    text = ' '.join((text or '').split())
    return text if len(text) <= limit else text[:limit - 1] + '…'


FORWARDED = {'sent': 'в Telegram', 'failed': 'НЕ ушло в Telegram', 'off': 'Telegram не настроен', 'pending': 'ждёт отправки'}


def cmd_support(args):
    import support
    if args.action == 'list':
        rows = support.listing(login=args.login, limit=args.limit)
        if not rows:
            print('Сообщений нет.')
            return 0
        for record in rows:
            pictures = f' · скриншотов: {len(record["images"])}' if record['images'] else ''
            kind = f'  {support.KINDS[record["kind"]]}' if record.get('kind') in support.KINDS else ''
            print(f'{record["id"]}  {when(record["created_at"])}  {record["login"]}{kind}  [{record["screen"] or "—"}]{pictures}'
                  f'  ({FORWARDED.get(record["forwarded"], record["forwarded"])})')
            print(f'    {_short(record["text"]) or "(без текста)"}')
        return 0
    if args.action == 'show':
        if not args.id:
            print('Укажи id сообщения: manage.py support show <id>')
            return 1
        record = support.get(args.id)
        if record is None:
            print('Такого сообщения нет.')
            return 1
        print(f'Сообщение {record["id"]} от {record["login"]}, {when(record["created_at"])}')
        if record.get('kind') in support.KINDS:
            print(f'Тип: {support.KINDS[record["kind"]]} ({record["kind"]})')
        print(f'Экран: {record["screen"] or "—"}; приложение: {record["platform"] or "—"} {record["app_version"] or ""}; язык: {record["language"] or "—"}')
        status = FORWARDED.get(record['forwarded'], record['forwarded'])
        print(f'Telegram: {status}' + (f' ({record["forward_error"]})' if record['forward_error'] else ''))
        print()
        print(record['text'] or '(без текста)')
        for path in support.image_paths(record):
            print(f'Скриншот: {path}')
        return 0
    if args.action == 'resend':
        if support.telegram_settings() is None:
            print('Telegram не настроен: задай SUPPORT_TELEGRAM_BOT_TOKEN и SUPPORT_TELEGRAM_CHAT_ID в /etc/wardrobe-ai.env.')
            return 1
        rows = [support.get(args.id)] if args.id else support.listing(limit=args.limit, forwarded=('failed', 'pending', 'off'))
        rows = [record for record in rows if record is not None]
        if not rows:
            print('Пересылать нечего.')
            return 0
        failed = 0
        for record in reversed(rows):
            result = support.forward(record['id'])
            failed += result != 'sent'
            print(f'{record["id"]}: {"отправлено" if result == "sent" else "не ушло — " + (support.get(record["id"]) or {}).get("forward_error", result)}')
        return 1 if failed else 0
    return 1


def parser():
    root = argparse.ArgumentParser(prog='manage.py', description='Закрытая бета TryLook: гранты и поддержка.')
    root.add_argument('--env-file', default=ENV_FILE, help=f'файл переменных сервиса (по умолчанию {ENV_FILE})')
    commands = root.add_subparsers(dest='command', required=True)
    grant = commands.add_parser('grant', help='выдать или изменить грант')
    grant.add_argument('login')
    grant.add_argument('--credits', type=int, default=25, help='примерок за период (по умолчанию 25)')
    grant.add_argument('--days', type=int, default=30, help='длина периода в днях, 1–90 (по умолчанию 30)')
    grant.add_argument('--note', default='', help='кто это, для себя')
    grant.add_argument('--by', default='', help='кто выдал (по умолчанию пользователь системы)')
    grant.add_argument('--restart', action='store_true', help='начать период заново с полным запасом')
    grant.add_argument('--new', action='store_true', help='завести аккаунт, если его нет; пароль напечатается')
    grant.add_argument('--password', default='', help='пароль нового аккаунта (иначе случайный)')
    grant.add_argument('--name', default='', help='имя нового аккаунта')
    grant.set_defaults(handler=cmd_grant)
    listing = commands.add_parser('list', help='действующие гранты')
    listing.add_argument('--all', action='store_true', help='и отозванные')
    listing.set_defaults(handler=cmd_list)
    revoke = commands.add_parser('revoke', help='отозвать грант')
    revoke.add_argument('login')
    revoke.set_defaults(handler=cmd_revoke)
    password = commands.add_parser('password', help='новый пароль для аккаунта (печатается один раз)')
    password.add_argument('login')
    password.set_defaults(handler=cmd_password)
    help_support = commands.add_parser('support', help='сообщения в поддержку')
    help_support.add_argument('action', choices=('list', 'show', 'resend'))
    help_support.add_argument('id', nargs='?', default='')
    help_support.add_argument('--login', default='', help='только этого аккаунта')
    help_support.add_argument('--limit', type=int, default=20)
    help_support.set_defaults(handler=cmd_support)
    return root


def main(argv=None):
    args = parser().parse_args(argv)
    if args.env_file and os.path.exists(args.env_file) and not load_env(args.env_file):
        print(f'Не удалось прочитать {args.env_file}: запусти через sudo.')
        return 1
    drop_privileges()
    sys.path.insert(0, str(HERE))
    return args.handler(args)


if __name__ == '__main__':
    sys.exit(main())
