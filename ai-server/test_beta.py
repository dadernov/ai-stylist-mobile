"""The closed beta on the server: grants and plan, support messages, the blocking-photo gate, manage.py."""
import asyncio
import contextlib
import io
import json
import os
import tempfile
import time
import unittest
import urllib.parse
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from PIL import Image

import access
import accounts
import app
import grants
import jobs
import manage
import photo_check
import support
from test_tryon_quality import upload

DAY = 86400
REAL_CLIENT = httpx.Client


def jpeg_with_location(size=(120, 200)):
    image = Image.new('RGB', size, (200, 40, 40))
    exif = Image.Exif()
    exif[0x010F] = 'PhoneMaker'  # Make
    exif[0x8825] = {2: (55.0, 45.0, 0.0), 4: (37.0, 37.0, 0.0)}  # GPS
    data = io.BytesIO()
    image.save(data, 'JPEG', exif=exif)
    return data.getvalue()


def png(size=(90, 180)):
    data = io.BytesIO()
    Image.new('RGBA', size, (10, 20, 30, 255)).save(data, 'PNG')
    return data.getvalue()


class Store(unittest.TestCase):
    """Temporary quota, accounts and support stores for one test."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            'AI_QUOTA_DB': self.temp.name + '/quota.sqlite3', 'AI_ACCOUNTS_DB': self.temp.name + '/accounts.sqlite3',
            'AI_SUPPORT_DB': self.temp.name + '/support.sqlite3', 'AI_SUPPORT_DIR': self.temp.name + '/support',
            'AI_CLIENT_TOKENS': 'test', 'AI_DAILY_CREDITS': '2', 'AI_GLOBAL_DAILY_CREDITS': '1000',
            'SUPPORT_TELEGRAM_BOT_TOKEN': '', 'SUPPORT_TELEGRAM_CHAT_ID': ''})
        self.env.start()
        access.reset_state_for_tests(); accounts.reset_state_for_tests(); support.reset_state_for_tests()
        grants.reset_state_for_tests()

    def tearDown(self):
        access.reset_state_for_tests(); accounts.reset_state_for_tests(); support.reset_state_for_tests()
        self.env.stop(); self.temp.cleanup()


class Grants(Store):
    def spend(self, owner, count, cost=1, prefix='job'):
        for index in range(count):
            jobs.start(owner, f'{prefix}{index}', f'{prefix}{index}', cost)
            jobs.attempt(owner, f'{prefix}{index}', cost)
            jobs.finish(owner, f'{prefix}{index}', {'outputUrl': 'x'})

    def test_without_a_grant_the_daily_default_applies(self):
        plan = jobs.plan('masha')
        self.assertEqual((plan['kind'], plan['credits'], plan['used'], plan['remaining']), ('free', 2, 0, 2))
        self.spend('masha', 2)
        with self.assertRaises(jobs.LimitReached) as refused:
            jobs.start('masha', 'third', 'third', 1)
        self.assertEqual(refused.exception.status_code, 429)
        self.assertIn('дневного лимита', refused.exception.detail)
        self.assertEqual(refused.exception.plan['remaining'], 0)
        tomorrow = time.strftime('%Y-%m-%dT00:00:00Z', time.gmtime(time.time() + DAY))
        self.assertEqual(refused.exception.plan['renewsAt'], tomorrow)

    def test_a_grant_replaces_the_daily_default_and_stops_at_its_credits(self):
        grants.give('masha', credits=3, days=30, note='сестра', granted_by='owner')
        self.spend('masha', 3)  # more than the daily 2
        plan = jobs.plan('masha')
        self.assertEqual((plan['kind'], plan['credits'], plan['used'], plan['remaining']), ('beta', 3, 3, 0))
        with self.assertRaises(jobs.LimitReached) as refused:
            jobs.start('masha', 'fourth', 'fourth', 1)
        self.assertIn('3 из 3', refused.exception.detail)
        self.assertEqual(refused.exception.plan['kind'], 'beta')
        self.assertEqual(access.spent_today('masha'), 3, 'the service-wide ledger still counts the grant')

    def test_a_failed_try_on_costs_the_grant_nothing(self):
        grants.give('masha', credits=1)
        jobs.start('masha', 'failed', 'failed', 1)
        self.assertEqual(jobs.plan('masha')['used'], 1, 'a running job holds its reservation')
        jobs.finish('masha', 'failed', {'error': 'provider failed'})
        self.assertEqual(jobs.plan('masha')['remaining'], 1)

    def test_try_ons_before_the_grant_do_not_count(self):
        self.spend('masha', 2, prefix='before')
        grants.give('masha', credits=25)
        self.assertEqual(jobs.plan('masha')['used'], 0)

    def test_a_new_period_starts_with_the_full_amount(self):
        started = time.time() - 29.5 * DAY
        grants.give('masha', credits=3, days=30, now=started)
        self.spend('masha', 3)
        self.assertEqual(jobs.plan('masha')['remaining'], 0)
        self.assertEqual(jobs.plan('masha')['renewsAt'], jobs._iso(started + 30 * DAY))
        later = jobs.plan('masha', now=time.time() + DAY)
        self.assertEqual((later['used'], later['remaining']), (0, 3))
        self.assertEqual(later['renewsAt'], jobs._iso(started + 60 * DAY))

    def test_changing_a_grant_keeps_its_period_unless_restarted(self):
        first, created = grants.give('masha', credits=3, now=time.time() - 5 * DAY)
        self.assertTrue(created)
        self.spend('masha', 3)
        changed, created = grants.give('masha', credits=5)
        self.assertFalse(created)
        self.assertEqual(changed['started_at'], first['started_at'])
        self.assertEqual(jobs.plan('masha')['remaining'], 2, 'more credits count at once')
        restarted, _ = grants.give('masha', credits=5, restart=True)
        self.assertGreater(restarted['started_at'], first['started_at'])
        self.assertEqual(jobs.plan('masha')['remaining'], 5)

    def test_revoking_returns_to_the_daily_default(self):
        grants.give('masha', credits=25)
        self.assertTrue(grants.revoke('masha'))
        self.assertFalse(grants.revoke('masha'))
        self.assertEqual(jobs.plan('masha')['kind'], 'free')
        self.assertEqual([g['login'] for g in grants.listing(include_revoked=True)], ['masha'])
        self.assertEqual(grants.listing(), [])
        again, created = grants.give('masha', credits=10)
        self.assertTrue(created)
        self.assertIsNone(again['revoked_at'])

    def test_bad_values_are_refused(self):
        for credits, days in ((0, 30), (25, 0), (25, 91)):
            with self.assertRaises(ValueError):
                grants.give('masha', credits=credits, days=days)

    def test_account_deletion_drops_the_grant(self):
        grants.give('masha', credits=25)
        jobs.purge_owner('masha')
        self.assertEqual(jobs.plan('masha')['kind'], 'free')

    def test_limit_reached_answers_with_the_plan(self):
        plan = {'kind': 'beta', 'credits': 25, 'used': 25, 'remaining': 0, 'renewsAt': '2027-01-20T10:00:00Z'}
        response = asyncio.run(app._limit_reached(None, jobs.LimitReached('Примерки закончились.', plan)))
        self.assertEqual(response.status_code, 429)
        self.assertEqual(json.loads(response.body), {'detail': 'Примерки закончились.', 'plan': plan})


class Http(Store):
    def setUp(self):
        super().setUp()
        self.token = accounts.register('masha', 'password-123')['token']
        self.headers = {'Authorization': 'Bearer test', 'X-Session-Token': self.token}
        self.client = TestClient(app.app)

    def tearDown(self):
        self.client.close()
        super().tearDown()

    def test_auth_me_carries_the_plan(self):
        me = self.client.get('/auth/me', headers=self.headers).json()
        self.assertEqual(me['plan']['kind'], 'free')
        self.assertEqual((me['spentToday'], me['dailyQuota']), (0, 2), 'the old fields stay')
        grants.give('masha', credits=25, days=30)
        plan = self.client.get('/auth/me', headers=self.headers).json()['plan']
        self.assertEqual({key: plan[key] for key in ('kind', 'credits', 'used', 'remaining')},
                         {'kind': 'beta', 'credits': 25, 'used': 0, 'remaining': 25})
        self.assertRegex(plan['renewsAt'], r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$')

    def test_a_message_is_stored_with_its_pictures_without_exif(self):
        response = self.client.post('/support', headers=self.headers,
                                    data={'text': 'Кнопка не нажимается', 'screen': 'profile', 'appVersion': '1.4.0',
                                          'platform': 'ios', 'language': 'ru'},
                                    files=[('images', ('a.jpg', jpeg_with_location(), 'image/jpeg')),
                                           ('images', ('b.png', png(), 'image/png'))])
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertRegex(body['createdAt'], r'Z$')
        record = support.get(body['id'])
        self.assertEqual((record['login'], record['text'], record['screen'], record['platform'], record['forwarded']),
                         ('masha', 'Кнопка не нажимается', 'profile', 'ios', 'off'))
        self.assertEqual(record['images'], ['1.jpg', '2.png'])
        folder = os.path.join(self.temp.name, 'support', body['id'])
        with Image.open(os.path.join(folder, '1.jpg')) as stored:
            self.assertEqual(len(stored.getexif()), 0)
            self.assertNotIn('exif', stored.info)
            self.assertEqual(stored.size, (120, 200))
        with Image.open(os.path.join(folder, '2.png')) as stored:
            self.assertEqual(stored.format, 'PNG')
        mine = self.client.get('/support/mine', headers=self.headers).json()['messages']
        self.assertEqual([(m['id'], m['text'], m['status'], m['images']) for m in mine],
                         [(body['id'], 'Кнопка не нажимается', 'received', 2)])

    def test_text_alone_is_enough_and_nothing_at_all_is_not(self):
        self.assertEqual(self.client.post('/support', headers=self.headers, files={'text': (None, 'Идея')}).status_code, 200)
        self.assertEqual(self.client.post('/support', headers=self.headers, files={'text': (None, '   ')}).status_code, 422)

    def test_too_many_or_too_large_pictures_store_nothing(self):
        five = [('images', (f'{i}.png', png(), 'image/png')) for i in range(5)]
        self.assertEqual(self.client.post('/support', headers=self.headers, files=[('text', (None, 'x'))] + five).status_code, 422)
        big = b'\xff\xd8' + b'0' * (5 * 1024 * 1024)
        self.assertEqual(self.client.post('/support', headers=self.headers,
                                          files=[('text', (None, 'x')), ('images', ('big.jpg', big, 'image/jpeg'))]).status_code, 413)
        broken = self.client.post('/support', headers=self.headers,
                                  files=[('text', (None, 'x')), ('images', ('a.png', png(), 'image/png')),
                                         ('images', ('b.jpg', b'not a picture', 'image/jpeg'))])
        self.assertEqual(broken.status_code, 422)
        self.assertEqual(support.listing(), [])
        self.assertFalse(os.path.exists(os.path.join(self.temp.name, 'support')) and os.listdir(os.path.join(self.temp.name, 'support')))

    def test_ten_messages_an_hour(self):
        for index in range(10):
            self.assertEqual(self.client.post('/support', headers=self.headers, files={'text': (None, f'#{index}')}).status_code, 200)
        refused = self.client.post('/support', headers=self.headers, files={'text': (None, 'ещё')})
        self.assertEqual(refused.status_code, 429)
        self.assertEqual(len(support.mine('masha')), 10)
        # An hour later the window is open again.
        self.assertEqual(support.submit('masha', 'позже', now=time.time() + 3601)['text'], 'позже')

    def test_a_request_for_more_tryons_is_marked_by_its_kind(self):
        response = self.client.post('/support', headers=self.headers,
                                    files={'text': (None, 'Прошу ещё примерок'), 'screen': (None, 'tryon-sheet'), 'kind': (None, 'more_tryons')})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(support.get(response.json()['id'])['kind'], 'more_tryons')
        self.assertEqual(self.client.get('/support/mine', headers=self.headers).json()['messages'][0]['kind'], 'more_tryons')
        # An unknown kind is an ordinary message; no kind at all too.
        odd = self.client.post('/support', headers=self.headers, files={'text': (None, 'hi'), 'kind': (None, 'drop table')}).json()
        self.assertEqual(support.get(odd['id'])['kind'], '')
        plain = self.client.post('/support', headers=self.headers, files={'text': (None, 'просто так')}).json()
        self.assertEqual(support.get(plain['id'])['kind'], '')

    def test_support_needs_a_signed_in_account(self):
        self.assertEqual(self.client.post('/support', headers={'Authorization': 'Bearer test'}, files={'text': (None, 'x')}).status_code, 401)
        self.assertEqual(self.client.get('/support/mine', headers={'Authorization': 'Bearer test'}).status_code, 401)

    def test_a_forgotten_password_can_be_reported_signed_out(self):
        access.reset_throttle_for_tests()
        app_only = {'Authorization': 'Bearer test', 'X-Real-IP': '10.0.0.1'}
        form = lambda login, text='', kind='password_reset': {'kind': (None, kind), 'login': (None, login), 'text': (None, text),
                                                              'platform': (None, 'ios'), 'language': (None, 'ru')}
        response = self.client.post('/support', headers=app_only, files=form('Masha', 'Сброс пароля для логина masha'))
        self.assertEqual(response.status_code, 200, response.text)
        record = support.get(response.json()['id'])
        self.assertEqual((record['login'], record['kind'], record['screen']), ('masha', 'password_reset', 'auth'))
        self.assertEqual(record['text'], 'Сброс пароля для логина masha')
        self.assertIn('СБРОС ПАРОЛЯ · manage.py password masha', support._header(record))
        # A login nobody has gets the same answer: the form does not tell which logins exist.
        unknown = self.client.post('/support', headers={**app_only, 'X-Real-IP': '10.0.0.2'}, files=form('nobody-here', 'как связаться: @nobody'))
        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(support.get(unknown.json()['id'])['text'], 'Сброс пароля для логина nobody-here\nкак связаться: @nobody')
        # Signed out, nothing else is taken: an ordinary message, a bad login, pictures, the app's token missing.
        self.assertEqual(self.client.post('/support', headers=app_only, files=form('masha', 'привет', kind='')).status_code, 401)
        self.assertEqual(self.client.post('/support', headers=app_only, files=form('ма ша')).status_code, 422)
        self.assertEqual(self.client.post('/support', headers=app_only,
                                          files=[*form('masha').items(), ('images', ('1.png', png(), 'image/png'))]).status_code, 422)
        self.assertEqual(self.client.post('/support', files=form('masha')).status_code, 401)
        # Few requests for one login, few from one address.
        self.assertEqual(self.client.post('/support', headers={**app_only, 'X-Real-IP': '10.0.0.3'}, files=form('masha')).status_code, 200)
        self.assertEqual(self.client.post('/support', headers={**app_only, 'X-Real-IP': '10.0.0.4'}, files=form('masha')).status_code, 429)
        for index in range(support.RESET_PER_ADDRESS_PER_HOUR):
            self.client.post('/support', headers={**app_only, 'X-Real-IP': '10.0.0.9'}, files=form(f'user{index}'))
        self.assertEqual(self.client.post('/support', headers={**app_only, 'X-Real-IP': '10.0.0.9'}, files=form('another')).status_code, 429)
        access.reset_throttle_for_tests()

    def test_one_sees_only_their_own_messages_and_deletion_removes_them(self):
        support.submit('dasha', 'чужое', images=[png()])
        support.submit('masha', 'своё')
        self.assertEqual([m['text'] for m in self.client.get('/support/mine', headers=self.headers).json()['messages']], ['своё'])
        support.purge_owner('dasha')
        self.assertEqual([r['login'] for r in support.listing()], ['masha'])


class Telegram(Store):
    def setUp(self):
        super().setUp()
        os.environ.update(SUPPORT_TELEGRAM_BOT_TOKEN='123:secret-token', SUPPORT_TELEGRAM_CHAT_ID='-100500')
        self.calls = []
        self.broken = False

    def transport(self, request):
        method = request.url.path.rsplit('/', 1)[-1]
        body = request.content.decode('utf-8', 'replace')
        self.calls.append((str(request.url), method, body))
        if self.broken:
            return httpx.Response(502, json={'ok': False, 'description': 'Bad Gateway'})
        return httpx.Response(200, json={'ok': True, 'result': {}})

    def client(self, **_):
        return REAL_CLIENT(transport=httpx.MockTransport(self.transport))

    def test_pictures_go_as_one_media_group_with_login_and_screen(self):
        record = support.submit('masha', 'Фото не грузится', screen='fitting-room', platform='ios', app_version='1.4',
                                images=[png(), jpeg_with_location()])
        self.assertEqual(support.forward(record['id'], client=self.client()), 'sent')
        self.assertEqual([call[1] for call in self.calls], ['sendMediaGroup'])
        url, _, body = self.calls[0]
        self.assertIn('/bot123:secret-token/sendMediaGroup', url)
        self.assertIn('attach://p0', body)
        self.assertIn('attach://p1', body)
        self.assertIn('-100500', body)
        media = json.loads(body.split('name="media"\r\n\r\n', 1)[1].split('\r\n--', 1)[0])
        self.assertEqual(len(media), 2)
        self.assertIn('masha', media[0]['caption'])
        self.assertIn('fitting-room', media[0]['caption'])
        self.assertIn('Фото не грузится', media[0]['caption'])
        self.assertNotIn('caption', media[1])
        self.assertEqual(support.get(record['id'])['forwarded'], 'sent')

    def test_a_request_for_more_tryons_says_so_first_in_the_chat(self):
        record = support.submit('masha', 'Прошу ещё примерок', screen='tryon-sheet', kind='more_tryons')
        self.assertEqual(support.forward(record['id'], client=self.client()), 'sent')
        text = urllib.parse.parse_qs(self.calls[0][2])['text'][0]
        self.assertTrue(text.startswith('ЗАПРОС ПРИМЕРОК'), text)
        self.assertIn('manage.py grant masha', text)

    def test_one_picture_is_a_photo_and_text_alone_a_message(self):
        one = support.submit('masha', 'одна картинка', images=[png()])
        support.forward(one['id'], client=self.client())
        alone = support.submit('masha', 'только текст')
        support.forward(alone['id'], client=self.client())
        self.assertEqual([call[1] for call in self.calls], ['sendPhoto', 'sendMessage'])

    def test_a_long_text_follows_the_pictures_in_full(self):
        record = support.submit('masha', 'а' * 1500, images=[png()])
        support.forward(record['id'], client=self.client())
        self.assertEqual([call[1] for call in self.calls], ['sendPhoto', 'sendMessage'])
        self.assertEqual(urllib.parse.parse_qs(self.calls[1][2])['text'][0].split('\n\n', 1)[1], 'а' * 1500)

    def test_a_failed_forward_keeps_the_message_and_resend_delivers_it(self):
        self.broken = True
        record = support.submit('masha', 'не ушло')
        self.assertEqual(support.forward(record['id'], client=self.client()), 'failed')
        stored = support.get(record['id'])
        self.assertEqual(stored['forwarded'], 'failed')
        self.assertIn('Bad Gateway', stored['forward_error'])
        self.assertNotIn('secret-token', stored['forward_error'])
        self.broken = False
        out = io.StringIO()
        with patch.object(support.httpx, 'Client', self.client), contextlib.redirect_stdout(out):
            code = manage.main(['--env-file', '', 'support', 'resend'])
        self.assertEqual(code, 0, out.getvalue())
        self.assertIn('отправлено', out.getvalue())
        self.assertEqual(support.get(record['id'])['forwarded'], 'sent')

    def test_an_unreachable_telegram_never_fails_the_send(self):
        token = accounts.register('masha', 'password-123')['token']
        def unreachable(request):
            raise httpx.ConnectError('no route', request=request)
        with patch.object(support.httpx, 'Client', lambda **_: REAL_CLIENT(transport=httpx.MockTransport(unreachable))), \
                TestClient(app.app) as client:
            response = client.post('/support', headers={'Authorization': 'Bearer test', 'X-Session-Token': token},
                                   files={'text': (None, 'привет')})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(support.get(response.json()['id'])['forwarded'], 'failed')

    def test_without_settings_nothing_is_sent(self):
        os.environ.update(SUPPORT_TELEGRAM_BOT_TOKEN='')
        record = support.submit('masha', 'тихо')
        self.assertEqual(support.forward(record['id'], client=self.client()), 'off')
        self.assertEqual(self.calls, [])


class Cli(Store):
    def run_cli(self, *argv):
        out = io.StringIO()
        with patch.object(manage, 'drop_privileges'), contextlib.redirect_stdout(out):
            code = manage.main(['--env-file', '', *argv])
        return code, out.getvalue()

    def test_grant_list_revoke(self):
        code, out = self.run_cli('grant', 'Masha', '--credits', '25', '--days', '30', '--note', 'сестра')
        self.assertEqual(code, 1)
        self.assertIn('Аккаунта «masha» нет', out)
        code, out = self.run_cli('grant', 'masha', '--new', '--note', 'сестра')
        self.assertEqual(code, 0, out)
        password = out.split('Пароль: ', 1)[1].split()[0]
        self.assertEqual(accounts.login_user('masha', password)['login'], 'masha')
        self.assertIn('25 примерок на 30 дн.', out)
        self.assertIn('осталось 25', out)
        code, out = self.run_cli('list')
        self.assertIn('masha: 25 на 30 дн.', out)
        self.assertIn('сестра', out)
        code, out = self.run_cli('grant', 'masha', '--credits', '40')
        self.assertIn('Грант изменён', out)
        self.assertEqual(grants.listing()[0]['credits'], 40)
        code, out = self.run_cli('revoke', 'masha')
        self.assertEqual(code, 0)
        self.assertIn('Грант отозван', out)
        self.assertIn('Грантов нет', self.run_cli('list')[1])
        self.assertEqual(self.run_cli('revoke', 'masha')[0], 1)

    def test_password_reset_prints_a_one_time_password(self):
        accounts.create('masha', 'old-password-1')
        session = accounts.login_user('masha', 'old-password-1')
        code, out = self.run_cli('password', 'Masha')
        self.assertEqual(code, 0, out)
        password = out.split('Новый пароль для masha: ', 1)[1].split()[0]
        self.assertEqual(len(password), manage.PASSWORD_LENGTH)
        self.assertFalse(set(password) & set('0Oo1lI'), 'readable aloud')
        self.assertEqual(out.count(password), 1, 'printed once')
        self.assertEqual(accounts.login_user('masha', password)['login'], 'masha')
        with self.assertRaises(HTTPException):
            accounts.login_user('masha', 'old-password-1')
        self.assertIsNone(accounts.session_owner(session['token']), 'every old session ends')
        # A second reset gives another password; the first one stops working.
        second = self.run_cli('password', 'masha')[1].split('Новый пароль для masha: ', 1)[1].split()[0]
        self.assertNotEqual(second, password)
        with self.assertRaises(HTTPException):
            accounts.login_user('masha', password)

    def test_password_reset_for_an_unknown_login(self):
        code, out = self.run_cli('password', 'nobody')
        self.assertEqual(code, 1)
        self.assertIn('Аккаунта «nobody» нет', out)

    def test_password_reset_lifts_a_lockout(self):
        accounts.create('masha', 'old-password-1')
        for _ in range(accounts.ADDRESS_MISSES):
            with self.assertRaises(HTTPException):
                accounts.login_user('masha', 'wrong-password', address='1.2.3.4')
        with self.assertRaises(HTTPException) as locked:
            accounts.login_user('masha', 'old-password-1', address='1.2.3.4')
        self.assertEqual(locked.exception.status_code, 429)
        password = self.run_cli('password', 'masha')[1].split('Новый пароль для masha: ', 1)[1].split()[0]
        self.assertEqual(accounts.login_user('masha', password, address='1.2.3.4')['login'], 'masha')

    def test_support_list_and_show(self):
        record = support.submit('masha', 'Не открывается примерочная', screen='fitting-room', images=[png()])
        code, out = self.run_cli('support', 'list')
        self.assertIn(record['id'], out)
        self.assertIn('Не открывается примерочная', out)
        code, out = self.run_cli('support', 'show', record['id'])
        self.assertEqual(code, 0)
        self.assertIn('fitting-room', out)
        self.assertIn(os.path.join(self.temp.name, 'support', record['id'], '1.png'), out)
        self.assertEqual(self.run_cli('support', 'show', '0000000000000000')[0], 1)

    def test_support_list_shows_a_request_for_more_tryons(self):
        record = support.submit('masha', 'Прошу ещё примерок', screen='profile', kind='more_tryons')
        support.submit('masha', 'обычное')
        code, out = self.run_cli('support', 'list')
        line = next(row for row in out.splitlines() if record['id'] in row)
        self.assertIn('ЗАПРОС ПРИМЕРОК', line)
        self.assertEqual(out.count('ЗАПРОС ПРИМЕРОК'), 1)
        self.assertIn('ЗАПРОС ПРИМЕРОК', self.run_cli('support', 'show', record['id'])[1])

    def test_a_table_from_before_kind_gets_the_column(self):
        support.reset_state_for_tests()
        path = os.environ['AI_SUPPORT_DB']
        if os.path.exists(path):
            os.remove(path)
        import sqlite3
        old = sqlite3.connect(path)
        old.execute("""CREATE TABLE support_messages (
            id TEXT PRIMARY KEY, login TEXT NOT NULL, text TEXT NOT NULL, screen TEXT NOT NULL DEFAULT '',
            app_version TEXT NOT NULL DEFAULT '', platform TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT '',
            images TEXT NOT NULL DEFAULT '[]', created_at REAL NOT NULL, status TEXT NOT NULL DEFAULT 'received',
            forwarded TEXT NOT NULL DEFAULT 'pending', forward_error TEXT NOT NULL DEFAULT '', forwarded_at REAL)""")
        old.execute("INSERT INTO support_messages (id, login, text, created_at) VALUES ('0123456789abcdef', 'masha', 'старое', 1)")
        old.commit(); old.close()
        self.assertEqual(support.get('0123456789abcdef')['kind'], '')
        self.assertEqual(support.submit('masha', 'ещё', kind='more_tryons')['kind'], 'more_tryons')

    def test_env_file_is_read_without_overriding(self):
        path = os.path.join(self.temp.name, 'env')
        with open(path, 'w') as handle:
            handle.write('# comment\nBETA_TEST_A=one\nBETA_TEST_B="two words"\nAI_DAILY_CREDITS=99\n')
        with patch.dict(os.environ, {}):
            self.assertTrue(manage.load_env(path))
            self.assertEqual((os.environ['BETA_TEST_A'], os.environ['BETA_TEST_B'], os.environ['AI_DAILY_CREDITS']),
                             ('one', 'two words', '2'))


class PhotoGate(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {'AI_QUOTA_DB': self.temp.name + '/quota.sqlite3', 'FAL_KEY': 'test',
                                           'AI_DAILY_CREDITS': '40', 'TRYON_FAL_UNITS': '1', 'AI_TRYON_PHOTO_GATE': 'true'})
        self.env.start(); access.reset_state_for_tests(); photo_check.forget_all()
        app._TRYON_LOOK_INFLIGHT.clear()
        app._TRYON_LOOK_LOCK = asyncio.Lock()
        self.patches = [patch.object(app, '_prepare_identity_source', return_value='prepared'),
                        patch.object(app, '_face_locked_output_url', AsyncMock(return_value='protected')),
                        patch.object(app, 'read_garment', return_value={}),
                        patch.object(app, '_load_image_from_url_or_data_url', AsyncMock(return_value=None))]
        for item in self.patches:
            item.start()
        self.provider = AsyncMock(return_value={'status': 'succeeded', 'outputUrl': 'https://test/look'})
        self.patches.append(patch.object(app.fal_tryon, 'generate', self.provider)); self.patches[-1].start()

    def tearDown(self):
        for item in self.patches:
            item.stop()
        photo_check.forget_all(); access.reset_state_for_tests(); self.env.stop(); self.temp.cleanup()

    async def generate(self, job_id='request_000000001'):
        return await app.tryon_generate_look(person_file=upload(), top_file=upload(), bottom_file=None, shoes_file=None,
                                             outer_file=None, tuck_mode='auto', compare_mode='false', quality_mode='quality',
                                             top_category='Рубашка', outer_category='', request_id=job_id, async_mode='false', device='a')

    async def test_a_blocking_photo_is_refused_before_anything_is_reserved(self):
        with patch.object(app.photo_check, 'issues', return_value=['arms', 'feet']):
            result = await self.generate()
        self.assertIsInstance(result, JSONResponse)
        self.assertEqual(result.status_code, 422)
        body = json.loads(result.body)
        self.assertEqual(body['photoProblems'], ['feet'])
        self.assertIn('не видно стоп', body['detail'])
        self.provider.assert_not_awaited()
        self.assertEqual(access.spent_today('a'), 0)
        self.assertIsNone(jobs.get('a', 'request_000000001'))

    async def test_a_warning_alone_lets_the_try_on_go(self):
        with patch.object(app.photo_check, 'issues', return_value=['arms', 'coat']):
            result = await self.generate()
        self.assertEqual(result['outputUrl'], 'protected')
        self.assertEqual(access.spent_today('a'), 1)

    async def test_an_unchecked_photo_is_let_through(self):
        with patch.object(app.photo_check, 'issues', side_effect=RuntimeError('parser missing')):
            result = await self.generate()
        self.assertEqual(result['outputUrl'], 'protected')

    async def test_the_photo_check_verdict_is_reused(self):
        with patch.object(app.access, 'throttle'), patch.object(app.photo_check, 'issues', return_value=['people']) as issues:
            self.assertEqual(app.tryon_photo_check(upload(), device='a'), {'issues': ['people'], 'blocking': ['people']})
            result = await self.generate()
        self.assertEqual(issues.call_count, 1)
        self.assertEqual(json.loads(result.body)['photoProblems'], ['people'])

    async def test_a_known_job_is_answered_as_before(self):
        with patch.object(app.photo_check, 'issues', return_value=[]):
            first = await self.generate()
        photo_check.forget_all()
        with patch.object(app.photo_check, 'issues', return_value=['person']) as issues:
            again = await self.generate()
        issues.assert_not_called()
        self.assertEqual(again['outputUrl'], first['outputUrl'])
        self.assertTrue(again.get('cached'))

    def test_the_tiers_cover_every_issue_once(self):
        self.assertEqual(set(photo_check.BLOCKING) & set(photo_check.WARNING), set())
        self.assertEqual(set(photo_check.BLOCKING) | set(photo_check.WARNING),
                         {'person', 'people', 'head', 'face', 'feet', 'arms', 'hands', 'coat', 'small'})
        self.assertEqual(set(photo_check.BLOCKING_REASONS), set(photo_check.BLOCKING))


if __name__ == '__main__':
    unittest.main()
