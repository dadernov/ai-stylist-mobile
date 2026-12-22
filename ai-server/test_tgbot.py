"""The beta's Telegram admin bot (tgbot.py): auth, accounts and grants, statistics, digest, alerts, polling state."""
import datetime
import json
import os
import re
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

import httpx

import access
import accounts
import grants
import jobs
import support
import tgbot

GROUP = -5579117987
OWNER = 1022033136
STRANGER = 555
# 22.12.2026 10:00 MSK.
TEN_AM = datetime.datetime(2026, 12, 22, 10, 0, tzinfo=tgbot.MSK).timestamp()


class FakeTelegram:
    """Records every Bot API call; getUpdates hands out what the test queued."""

    def __init__(self):
        self.calls, self.queue = [], []

    def call(self, method, payload=None, files=None, timeout=None):
        self.calls.append((method, payload or {}, files))
        if method == 'getUpdates':
            batch, self.queue = self.queue, []
            return batch
        if method == 'getMe':
            return {'id': 1, 'username': 'trylook_bot'}
        return {'message_id': len(self.calls)}

    def texts(self):
        return [payload['text'] for method, payload, _ in self.calls if method == 'sendMessage']

    def sent(self, method):
        return [payload for name, payload, _ in self.calls if name == method]


class Clock:
    def __init__(self, now):
        self.now = now

    def __call__(self):
        return self.now


def message(text, user=OWNER, chat=GROUP, username='den_dernov', date=None, message_id=7):
    chat_type = 'private' if chat == user else 'group'
    return {'message_id': message_id, 'date': int(date if date is not None else time.time()), 'text': text,
            'from': {'id': user, 'username': username}, 'chat': {'id': chat, 'type': chat_type}}


class BotCase(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            'AI_QUOTA_DB': self.temp.name + '/quota.sqlite3', 'AI_ACCOUNTS_DB': self.temp.name + '/accounts.sqlite3',
            'AI_SUPPORT_DB': self.temp.name + '/support.sqlite3', 'AI_SUPPORT_DIR': self.temp.name + '/support',
            'AI_DAILY_CREDITS': '80', 'AI_GLOBAL_DAILY_CREDITS': '1000',
            'SUPPORT_TELEGRAM_BOT_TOKEN': '', 'SUPPORT_TELEGRAM_CHAT_ID': '', 'TGBOT_EXPO_LINK': ''})
        self.env.start()
        access.reset_state_for_tests(); accounts.reset_state_for_tests(); support.reset_state_for_tests()
        grants.reset_state_for_tests()
        jobs._schema_connection = None
        self.telegram = FakeTelegram()
        self.clock = Clock(time.time())
        self.bot = self.make_bot()

    def make_bot(self, admins=(OWNER,)):
        state = tgbot.State(self.temp.name + '/tgbot.sqlite3')
        self.states = getattr(self, 'states', []) + [state]
        return tgbot.Bot(self.telegram, str(GROUP), admins, state,
                         clock=self.clock, journal=lambda *args: None, alive=lambda: True, sleep=lambda seconds: None,
                         qr=lambda link: b'png')

    def tearDown(self):
        for state in self.states:
            state.db.close()
        access.reset_state_for_tests(); accounts.reset_state_for_tests(); support.reset_state_for_tests()
        jobs._schema_connection = None
        self.env.stop(); self.temp.cleanup()

    def say(self, text, **kwargs):
        before = len(self.telegram.calls)
        self.bot.process({'update_id': 1, 'message': message(text, **kwargs)})
        return self.telegram.calls[before:]

    def users(self):
        return accounts._database().execute('SELECT login, display_name FROM users ORDER BY login').fetchall()


class Parsing(BotCase):
    def test_commands_and_their_arguments(self):
        self.assertEqual(tgbot.parse_command('/stats week'), ('stats', 'week'))
        self.assertEqual(tgbot.parse_command('/New_User  Маша Иванова '), ('new_user', 'Маша Иванова'))
        self.assertEqual(tgbot.parse_command('/stats@trylook_bot today', 'trylook_bot'), ('stats', 'today'))
        self.assertEqual(tgbot.parse_command('/stats@TryLook_Bot', 'trylook_bot'), ('stats', ''))
        self.assertIsNone(tgbot.parse_command('/help@other_bot', 'trylook_bot'))
        self.assertIsNone(tgbot.parse_command('привет'))

    def test_admin_ids(self):
        self.assertEqual(tgbot.admin_ids('1022033136, 42 ,x,'), {1022033136, 42})
        self.assertEqual(tgbot.admin_ids(''), set())

    def test_transliteration(self):
        self.assertEqual(tgbot.login_base('Маша Иванова'), 'masha.ivanova')
        self.assertEqual(tgbot.login_base('Юлия Щербакова-Ёлкина'), 'yuliya.shcherbakova-elkina')
        self.assertEqual(tgbot.login_base('Хаким Цой'), 'khakim.tsoy')
        self.assertEqual(tgbot.login_base('José Müller'), 'jose.muller')
        self.assertTrue(accounts.LOGIN_PATTERN.match(tgbot.login_base('Александра-Виктория Константинопольская-Щедрина')))

    def test_password(self):
        passwords = {tgbot.new_password() for _ in range(50)}
        self.assertEqual(len(passwords), 50)
        for password in passwords:
            self.assertEqual(len(password), 12)
            self.assertFalse(set(password) - set(tgbot.PASSWORD_ALPHABET))
            self.assertFalse(set(password) & set('0Oo1lI'))

    def test_long_text_splits_under_the_limit(self):
        text = '\n'.join(f'строка {index} ' + 'x' * 90 for index in range(200))
        chunks = tgbot.split_message(text)
        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(len(chunk) <= 4000 for chunk in chunks))
        self.assertEqual('\n'.join(chunks), text)
        self.assertTrue(all(len(chunk) <= 4000 for chunk in tgbot.split_message('y' * 9000)))


class Auth(BotCase):
    def test_an_admin_in_the_group_is_answered(self):
        calls = self.say('/help')
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][1]['chat_id'], GROUP)
        self.assertIn('/new_user', calls[0][1]['text'])

    def test_a_stranger_in_the_group_is_ignored(self):
        self.assertEqual(self.say('/new_user Маша Иванова', user=STRANGER), [])
        self.assertEqual(self.users(), [])

    def test_an_admin_in_another_chat_is_ignored(self):
        self.assertEqual(self.say('/help', chat=-100123), [])

    def test_private_chat_with_an_admin_works_and_with_a_stranger_does_not(self):
        self.assertEqual(len(self.say('/help', chat=OWNER)), 1)
        self.assertEqual(self.say('/help', user=STRANGER, chat=STRANGER), [])

    def test_no_admins_means_nobody(self):
        self.bot = self.make_bot(admins=tgbot.admin_ids(''))
        self.assertEqual(self.say('/help'), [])

    def test_ignored_senders_are_logged_once_an_hour(self):
        with patch.object(tgbot, 'log') as logged:
            for _ in range(3):
                self.say('/help', user=STRANGER)
            self.assertEqual(logged.call_count, 1)
            self.clock.now += 3601
            self.say('/help', user=STRANGER)
            self.assertEqual(logged.call_count, 2)

    def test_unknown_command_gets_a_hint_and_plain_talk_nothing(self):
        self.assertIn('/help', self.say('/foo')[0][1]['text'])
        self.assertEqual(self.say('просто разговор в группе'), [])


class NewUser(BotCase):
    def created(self, calls):
        text = next(payload['text'] for method, payload, _ in calls if method == 'sendMessage')
        login = re.search(r'Логин: <code>([^<]+)</code>', text).group(1)
        password = re.search(r'Пароль: <code>([^<]+)</code>', text).group(1)
        return login, password, text

    def test_account_password_and_grant(self):
        calls = self.say('/new_user Маша Иванова')
        login, password, text = self.created(calls)
        self.assertEqual(login, 'masha.ivanova')
        self.assertEqual(len(password), 12)
        self.assertIn(tgbot.EXPO_LINK, text)
        self.assertIn('удали это сообщение', text)
        self.assertEqual(self.users(), [('masha.ivanova', 'Маша')])
        self.assertEqual(accounts.login_user(login, password)['login'], login)
        grant = grants.listing()[0]
        self.assertEqual((grant['login'], grant['credits'], grant['period_days']), ('masha.ivanova', 25, 30))
        self.assertEqual(grant['note'], 'Маша Иванова · tg:@den_dernov')
        self.assertEqual(jobs.plan(login)['remaining'], 25)
        self.assertEqual(len([call for call in calls if call[0] == 'sendPhoto']), 1)

    def test_a_double_tap_does_not_make_a_second_account(self):
        first, _, _ = self.created(self.say('/new_user Маша Иванова'))
        self.clock.now += 20
        repeat = self.say('/new_user  маша иванова')
        self.assertIn('уже заведён', repeat[0][1]['text'])
        self.assertNotIn('Пароль:', repeat[0][1]['text'])
        self.assertEqual(len(self.users()), 1)
        # Later, the same name is another person: the login gets a number.
        self.clock.now += 61
        second, _, _ = self.created(self.say('/new_user Маша Иванова'))
        self.assertEqual((first, second), ('masha.ivanova', 'masha.ivanova2'))

    def test_collision_with_an_existing_login(self):
        accounts.create('masha.ivanova', 'something-long', 'Мария')
        accounts.create('masha.ivanova2', 'something-long', 'Мария')
        login, _, _ = self.created(self.say('/new_user Маша Иванова'))
        self.assertEqual(login, 'masha.ivanova3')

    def test_two_step_flow(self):
        prompt = self.say('/new_user')
        self.assertEqual(prompt[0][1]['text'], 'Имя и фамилия?')
        self.assertTrue(prompt[0][1]['reply_markup']['force_reply'])
        # Another admin's words are not the answer.
        self.bot.admins.add(42)
        self.assertEqual(self.say('Пётр Петров', user=42), [])
        login, _, _ = self.created(self.say('Пётр Петров'))
        self.assertEqual(login, 'petr.petrov')
        # The answer is taken once.
        self.assertEqual(self.say('Ещё Кто-то'), [])

    def test_two_step_flow_expires(self):
        self.say('/new_user')
        self.clock.now += 301
        self.assertEqual(self.say('Пётр Петров'), [])
        self.assertEqual(self.users(), [])

    def test_a_name_without_letters(self):
        self.assertIn('имя и фамилию', self.say('/new_user 123 !!!')[0][1]['text'].lower())
        self.assertEqual(self.users(), [])

    def test_the_qr_decodes_to_the_link(self):
        try:
            import cv2
            import numpy
        except ImportError:
            self.skipTest('no OpenCV')
        picture = tgbot.expo_qr_png(tgbot.EXPO_LINK)
        image = cv2.imdecode(numpy.frombuffer(picture, numpy.uint8), cv2.IMREAD_COLOR)
        self.assertEqual(cv2.QRCodeDetector().detectAndDecode(image)[0], tgbot.EXPO_LINK)


class GrantCommands(BotCase):
    def setUp(self):
        super().setUp()
        accounts.create('masha', 'something-long', 'Маша')

    def test_grant_restart_revoke(self):
        self.assertIn('Грант выдан', self.say('/grant masha')[0][1]['text'])
        self.assertEqual(grants.listing()[0]['credits'], 25)
        self.assertIn('Грант изменён', self.say('/grant Masha 40 14')[0][1]['text'])
        grant = grants.listing()[0]
        self.assertEqual((grant['credits'], grant['period_days'], grant['granted_by']), (40, 14, 'tg:@den_dernov'))
        self.clock.now += 5
        with patch('time.time', return_value=grant['started_at'] + 100):
            self.assertIn('Период начат заново', self.say('/restart_grant masha')[0][1]['text'])
        self.assertGreater(grants.listing()[0]['started_at'], grant['started_at'])
        self.assertEqual(grants.listing()[0]['credits'], 40)
        self.assertIn('отозван', self.say('/revoke masha')[0][1]['text'])
        self.assertEqual(grants.listing(), [])
        self.assertIn('нет действующего', self.say('/revoke masha')[0][1]['text'])

    def test_bad_values_and_unknown_logins(self):
        self.assertIn('Неверное значение', self.say('/grant masha 0')[0][1]['text'])
        self.assertIn('Неверное значение', self.say('/grant masha 25 1000')[0][1]['text'])
        self.assertIn('нет', self.say('/grant nobody')[0][1]['text'])
        self.assertIn('Укажи логин', self.say('/grant')[0][1]['text'])
        self.assertEqual(grants.listing(), [])


def seed_job(owner, job_id, created, status, attempted=1, result=None):
    db = jobs._database()
    with db:
        db.execute('INSERT INTO tryon_jobs(owner,id,fingerprint,day,reserved,attempted,status,result,created,updated) '
                   'VALUES(?,?,?,?,?,?,?,?,?,?)', (owner, job_id, job_id, tgbot.utc_day(created), 1, attempted, status,
                                                   json.dumps(result, ensure_ascii=False) if result else None, created, created + 30))


class Statistics(BotCase):
    def setUp(self):
        super().setUp()
        now = self.clock.now
        for login in ('anna', 'boris', 'vera'):
            accounts.create(login, 'something-long', login.title())
        db = accounts._database()
        db.execute("UPDATE users SET created_at=? WHERE login='vera'", (now - 20 * 86400,))
        db.commit()
        grants.give('anna', 25, 30, now=now - 3 * 86400)
        seed_job('anna', 'a1', now - 3600, 'succeeded')
        seed_job('anna', 'a2', now - 2 * 86400, 'succeeded')
        seed_job('anna', 'a3', now - 2 * 86400, 'failed', attempted=0)
        seed_job('boris', 'b1', now - 600, 'running')
        seed_job('vera', 'v1', now - 20 * 86400, 'succeeded')  # outside the week
        support.submit('anna', 'Прошу ещё примерок', kind='more_tryons', now=now - 3600)
        support.submit('boris', 'не грузится', now=now - 4 * 86400)
        # The accounts above were made a moment after `now`.
        self.clock.now += 5

    def test_numbers_of_the_week(self):
        data = tgbot.collect_stats(self.clock.now - 7 * 86400, self.clock.now)
        self.assertEqual((data['started'], data['succeeded'], data['failed'], data['running']), (4, 2, 1, 1))
        self.assertEqual(data['credits'], 3)
        self.assertEqual(data['active'], 2)
        self.assertEqual(data['new_users'], 2)
        self.assertEqual((data['support'], data['more_tryons']), (2, 1))
        self.assertEqual(data['granted'], 1)
        self.assertIsNone(data['fal_usd'])

    def test_stats_command(self):
        text = self.say('/stats')[0][1]['text']
        self.assertIn('за 7 дней', text)
        self.assertIn('Примерки: 4 начато · 2 готово · 1 ошибка · 1 идёт', text)
        self.assertIn('Кредитов потрачено: 3', text)
        self.assertIn('Поддержка: 2 сообщения, из них запросов примерок: 1', text)
        self.assertIn('нет данных', text)
        month = self.say('/stats month')[0][1]['text']
        self.assertIn('Примерки: 5 начато', month)
        self.assertIn('Период', self.say('/stats year')[0][1]['text'])

    def test_journal_numbers_when_readable(self):
        lines = ['Try-on timing: stage=outfit; usd=0.035; error=None', 'Try-on refused: photo feet',
                 'Garment flat: 9 s, usd=0.027']
        data = tgbot.collect_stats(self.clock.now - 86400, self.clock.now, journal=lambda *args: lines)
        self.assertEqual((data['photo_refusals'], data['fal_usd']), (1, 0.06))

    def test_users_list(self):
        text = self.say('/users')[0][1]['text']
        self.assertIn('Бета: 3 аккаунта', text)
        self.assertIn('<code>anna</code> · Anna · грант', text)
        self.assertIn('2 из 25, осталось 23', text)
        self.assertIn(f'последняя примерка {tgbot.ddmm(self.clock.now - 3600)}', text)
        self.assertIn('<code>vera</code> · Vera · без гранта', text)
        self.assertIn('сегодня 0 из 80', text)

    def test_users_pages(self):
        for index in range(25):
            accounts.create(f'user{index:02d}', 'something-long')
        first = self.say('/users')[0][1]['text']
        self.assertIn('стр. 1/2', first)
        self.assertIn('Дальше: /users 2', first)
        self.assertEqual(first.count('последняя примерка'), 20)
        second = self.say('/users 2')[0][1]['text']
        self.assertEqual(second.count('последняя примерка'), 8)
        self.assertNotIn('Дальше', second)

    def test_support_list(self):
        text = self.say('/support')[0][1]['text']
        self.assertIn('ЗАПРОС ПРИМЕРОК', text)
        self.assertIn('Прошу ещё примерок', text)
        self.assertIn('не грузится', text)
        self.assertIn('ждёт отправки', text)

    def test_the_server_databases_are_only_read(self):
        os.chmod(os.environ['AI_QUOTA_DB'], 0o444)
        try:
            data = tgbot.collect_stats(self.clock.now - 7 * 86400, self.clock.now)
        finally:
            os.chmod(os.environ['AI_QUOTA_DB'], 0o644)
        self.assertEqual(data['started'], 4)


class Resend(BotCase):
    def test_resend_forwards_failed_messages(self):
        record = support.submit('anna', 'текст', now=self.clock.now - 600)
        support._mark(record['id'], 'failed', 'boom')
        with patch.object(support, 'forward', return_value='sent') as forward:
            self.assertIn('Переслано: 1 из 1', self.say('/resend')[0][1]['text'])
        forward.assert_called_once_with(record['id'])
        support._mark(record['id'], 'sent')
        self.assertIn('нечего', self.say('/resend')[0][1]['text'])


class Digest(BotCase):
    def test_once_a_day_at_ten_moscow_time(self):
        accounts.create('anna', 'something-long')
        support.submit('anna', 'Прошу ещё примерок', kind='more_tryons', now=TEN_AM - 3600)
        seed_job('anna', 'a1', TEN_AM - 12 * 3600, 'succeeded')
        self.clock.now = TEN_AM - 60
        self.bot.tick()
        self.assertEqual(self.telegram.texts(), [])
        self.clock.now = TEN_AM + 5
        self.bot.tick()
        texts = self.telegram.texts()
        self.assertEqual(len(texts), 1)
        self.assertIn('итоги за 21.12', texts[0])
        self.assertIn('Примерки: 1 начато · 1 готово', texts[0])
        self.assertIn('<code>/grant anna</code>', texts[0])
        self.assertEqual(self.telegram.sent('sendMessage')[0]['chat_id'], str(GROUP))
        self.assertLessEqual(len(texts[0].split('\n')), 9)
        self.clock.now = TEN_AM + 1800
        self.bot.tick()
        # A restart the same day sends nothing again.
        self.make_bot().tick()
        self.assertEqual(len(self.telegram.texts()), 1)
        self.clock.now = TEN_AM + 86400
        self.bot.tick()
        self.assertEqual(len(self.telegram.texts()), 2)
        self.assertIn('Запросов примерок нет', self.telegram.texts()[1])

    def test_a_request_already_answered_is_not_listed(self):
        accounts.create('anna', 'something-long')
        support.submit('anna', 'Прошу ещё примерок', kind='more_tryons', now=TEN_AM - 3600)
        grants.give('anna', 40, 30, now=TEN_AM - 600)
        self.clock.now = TEN_AM
        self.assertNotIn('/grant anna', self.bot.digest_text(TEN_AM))


class Alerts(BotCase):
    def setUp(self):
        super().setUp()
        self.bot.maybe_digest = lambda now: False

    def test_failure_rate_is_reported_once_an_hour(self):
        now = self.clock.now
        for index in range(10):
            seed_job('anna', f'j{index}', now - 900 + index, 'failed' if index < 6 else 'succeeded', attempted=0)
        self.bot.tick()
        self.assertEqual(len(self.telegram.texts()), 1)
        self.assertIn('6 из последних 10', self.telegram.texts()[0])
        self.clock.now += 300
        self.bot.tick()
        self.assertEqual(len(self.telegram.texts()), 1)
        # An hour on, with no new jobs the old bad run stays quiet; a new failure rings again.
        self.clock.now += 3600
        self.bot.tick()
        self.assertEqual(len(self.telegram.texts()), 1)
        seed_job('anna', 'j10', self.clock.now - 60, 'failed', attempted=0)
        self.clock.now += 300
        self.bot.tick()
        self.assertEqual(len(self.telegram.texts()), 2)

    def test_half_failed_is_not_an_alarm(self):
        for index in range(10):
            seed_job('anna', f'j{index}', self.clock.now - 900 + index, 'failed' if index < 5 else 'succeeded')
        self.assertNotIn('tryon:failures', self.bot.collect_alerts(self.clock.now))

    def test_balance_errors_in_the_jobs(self):
        seed_job('anna', 'j1', self.clock.now - 120, 'failed', attempted=0,
                 result={'status': 'failed', 'error': tgbot.BALANCE_ERROR})
        problems = self.bot.collect_alerts(self.clock.now)
        self.assertIn('fal:balance', problems)

    def test_balance_errors_in_the_journal(self):
        self.bot.journal = lambda *args: ['Try-on timing: error=fal submit failed (403)']
        self.assertIn('fal:balance', self.bot.collect_alerts(self.clock.now))

    def test_server_down_and_back(self):
        self.bot.alive = lambda: False
        self.bot.tick()
        self.assertIn('не отвечает', self.telegram.texts()[-1])
        self.bot.alive = lambda: True
        self.clock.now += 300
        self.bot.tick()
        self.assertIn('снова отвечает', self.telegram.texts()[-1])
        self.assertEqual(len(self.telegram.texts()), 2)


class Polling(BotCase):
    def test_offset_is_saved_and_reused(self):
        now = self.clock.now
        self.telegram.queue = [{'update_id': 5, 'message': message('/help', date=now + 1)},
                               {'update_id': 6, 'message': message('/help', user=STRANGER, date=now + 1)}]
        self.bot.poll()
        self.assertEqual(len(self.telegram.texts()), 1)
        self.assertEqual(self.telegram.sent('getUpdates')[0]['allowed_updates'], ['message'])
        self.assertNotIn('offset', self.telegram.sent('getUpdates')[0])
        again = self.make_bot()
        again.poll()
        self.assertEqual(self.telegram.sent('getUpdates')[-1]['offset'], 7)

    def test_the_first_run_skips_what_came_before_it(self):
        self.telegram.queue = [{'update_id': 3, 'message': message('/new_user Старый Запрос', date=self.clock.now - 3600)},
                               {'update_id': 4, 'message': message('/help', date=self.clock.now + 1)}]
        self.bot.poll()
        self.assertEqual(self.users(), [])
        self.assertEqual(len(self.telegram.texts()), 1)
        # Later runs handle what waited while the bot was down.
        self.clock.now += 600
        later = self.make_bot()
        self.telegram.queue = [{'update_id': 5, 'message': message('/help', date=self.clock.now - 300)}]
        later.poll()
        self.assertEqual(len(self.telegram.texts()), 2)

    def test_a_failing_handler_does_not_stop_the_batch(self):
        self.telegram.queue = [{'update_id': 1, 'message': message('/users', date=self.clock.now + 1)},
                               {'update_id': 2, 'message': message('/help', date=self.clock.now + 1)}]
        with patch.object(tgbot, 'beta_users', side_effect=RuntimeError('boom')), patch('traceback.print_exc'):
            self.bot.poll()
        self.assertEqual(len(self.telegram.texts()), 1)
        self.assertEqual(self.bot.state.get('offset'), '3')


class Journal(unittest.TestCase):
    def run_with(self, returncode, stdout='', stderr=''):
        done = subprocess.CompletedProcess([], returncode, stdout, stderr)
        with patch('subprocess.run', return_value=done):
            return tgbot.read_journal(0, 60, 'usd=')

    def test_unreadable_journal_is_no_data(self):
        self.assertIsNone(self.run_with(1, stderr='No journal files were opened due to insufficient permissions.'))
        self.assertIsNone(self.run_with(0, stderr='Hint: You are currently not seeing messages from other users and the system.'))
        with patch('subprocess.run', side_effect=FileNotFoundError):
            self.assertIsNone(tgbot.read_journal(0, 60, 'usd='))

    def test_readable_journal(self):
        self.assertEqual(self.run_with(1, stdout='-- No entries --\n'), [])
        self.assertEqual(self.run_with(0, stdout='a usd=0.03\nb usd=0.04\n'), ['a usd=0.03', 'b usd=0.04'])


class TelegramApi(unittest.TestCase):
    def test_calls_and_errors_never_show_the_token(self):
        seen = []

        def handler(request):
            seen.append(request)
            if request.url.path.endswith('/sendMessage'):
                return httpx.Response(200, json={'ok': True, 'result': {'message_id': 1}})
            return httpx.Response(401, json={'ok': False, 'description': 'Unauthorized'})

        api = tgbot.Telegram('123:SECRET', 'https://tg.test', httpx.Client(transport=httpx.MockTransport(handler)))
        self.assertEqual(api.call('sendMessage', {'chat_id': 1, 'text': 'hi'}), {'message_id': 1})
        self.assertEqual(json.loads(seen[0].content), {'chat_id': 1, 'text': 'hi'})
        with self.assertRaises(tgbot.TelegramError) as caught:
            api.call('getMe')
        self.assertNotIn('SECRET', str(caught.exception))

        def broken(request):
            raise httpx.ConnectError(f'cannot reach {request.url}')

        api = tgbot.Telegram('123:SECRET', 'https://tg.test', httpx.Client(transport=httpx.MockTransport(broken)))
        with self.assertRaises(tgbot.TelegramError) as caught:
            api.call('getUpdates')
        self.assertNotIn('SECRET', str(caught.exception))


if __name__ == '__main__':
    unittest.main()
