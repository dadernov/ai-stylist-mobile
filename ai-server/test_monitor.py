"""deploy/monitor.py with fakes: no network, no systemd, no mail."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from urllib.error import HTTPError, URLError

spec = importlib.util.spec_from_file_location('monitor', Path(__file__).parent / 'deploy' / 'monitor.py')
monitor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(monitor)


class Answer:
    def __init__(self, status=200, body=b'{}'):
        self.status, self.body = status, body

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self, *_):
        return self.body


class Checks(unittest.TestCase):
    def test_disk_alerts_only_under_the_threshold(self):
        usage = lambda free: (lambda _: SimpleNamespace(total=100, free=free))
        self.assertIn('disk', monitor.check_disk('/', usage(14)))
        self.assertEqual(monitor.check_disk('/', usage(15)), {})

    def test_memory_swap_and_pressure(self):
        with tempfile.TemporaryDirectory() as folder:
            info, pressure = Path(folder) / 'm', Path(folder) / 'p'
            pressure.write_text('some avg10=1 avg60=1 avg300=30 total=1\nfull avg10=0 avg60=0 avg300=12.5 total=1\n')
            info.write_text('MemAvailable: 102400 kB\nSwapTotal: 1000 kB\nSwapFree: 50 kB\n')
            self.assertEqual(set(monitor.check_memory(info, pressure)), {'memory', 'swap', 'pressure'})
            pressure.write_text('full avg10=0 avg60=0 avg300=1.0 total=1\n')
            info.write_text('MemAvailable: 668000 kB\nSwapTotal: 1000 kB\nSwapFree: 500 kB\n')
            self.assertEqual(monitor.check_memory(info, pressure), {})
            self.assertEqual(monitor.check_memory(info, Path(folder) / 'no-psi'), {})

    def test_services(self):
        states = {'wardrobe-ai': 'active', 'nginx': 'failed'}
        run = lambda command: SimpleNamespace(stdout=states[command[-1]] + '\n')
        self.assertEqual(set(monitor.check_services(run)), {'service:nginx'})

    def test_api_up_on_a_refusal_down_on_5xx_or_silence(self):
        def refused(*_, **__):
            raise HTTPError('u', 401, 'no', {}, None)

        def bad(*_, **__):
            raise HTTPError('u', 502, 'no', {}, None)

        def silent(*_, **__):
            raise URLError('down')
        self.assertEqual(monitor.check_api('https://x/', lambda *_, **__: Answer()), {})
        self.assertEqual(monitor.check_api('https://x/', refused), {})
        self.assertIn('api', monitor.check_api('https://x/', bad))
        self.assertIn('api', monitor.check_api('https://x/', silent))
        self.assertIn('config:url', monitor.check_api('', silent))

    def test_certificate(self):
        self.assertIn('certificate', monitor.check_certificate('https://x.example/', lambda *_: 13))
        self.assertEqual(monitor.check_certificate('https://x.example/', lambda *_: 14), {})
        self.assertEqual(monitor.check_certificate('http://x.example/', lambda *_: 1), {})

    def test_fal_journal_tells_money_from_other_failures(self):
        ok = 'Try-on timing: stage=outfit; error=None'
        self.assertEqual(monitor.check_fal_journal([ok]), {})
        self.assertEqual(set(monitor.check_fal_journal(['x error=fal submit failed (403); y'])), {'fal:balance'})
        self.assertEqual(set(monitor.check_fal_journal(['x error=fal submit failed (402); y'])), {'fal:balance'})
        self.assertEqual(monitor.check_fal_journal(['error=fal submit failed (500)'] * 2), {})
        self.assertEqual(set(monitor.check_fal_journal(['error=fal submit failed (500)'] * 3)), {'fal:failures'})

    def test_fal_balance_needs_the_admin_key_and_never_echoes_it(self):
        seen = []

        def opener(request, timeout):
            seen.append(request.get_header('Authorization'))
            return Answer(body=json.dumps({'credits': {'current_balance': 2.5, 'currency': 'USD'}}).encode())
        self.assertEqual(monitor.check_fal_balance('', opener), {})
        self.assertEqual(seen, [])
        low = monitor.check_fal_balance('secret-admin', opener)
        self.assertEqual(seen, ['Key secret-admin'])
        self.assertIn('fal:low-balance', low)
        self.assertNotIn('secret-admin', str(low))
        self.assertEqual(monitor.check_fal_balance('secret-admin', opener, minimum=1), {})

        def forbidden(request, timeout):
            raise HTTPError('u', 403, 'secret-admin', {}, None)
        broken = monitor.check_fal_balance('secret-admin', forbidden)
        self.assertIn('fal:balance-check', broken)
        self.assertNotIn('secret-admin', str(broken))

    def test_a_broken_check_is_reported_without_its_message(self):
        original = monitor.check_disk
        monitor.check_disk = lambda: (_ for _ in ()).throw(OSError('/secret/path'))
        try:
            problems = monitor.collect({'MONITOR_URL': ''})
        finally:
            monitor.check_disk = original
        self.assertIn('check:disk', problems)
        self.assertNotIn('/secret/path', str(problems))


class Letters(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.state = Path(self.temp.name) / 'sub' / 'state.json'
        self.sent = []

    def sender(self, subject, body):
        self.sent.append((subject, body))

    def test_one_letter_per_six_hours_then_a_repeat_then_recovery(self):
        problem = {'disk': 'мало места'}
        monitor.run_once(problem, self.state, 1000, self.sender)
        self.assertEqual(len(self.sent), 1)
        self.assertIn('мало места', self.sent[0][1])
        monitor.run_once(problem, self.state, 1000 + 600, self.sender)
        monitor.run_once(problem, self.state, 1000 + 6 * 3600 - 1, self.sender)
        self.assertEqual(len(self.sent), 1)
        monitor.run_once(problem, self.state, 1000 + 6 * 3600, self.sender)
        self.assertEqual(len(self.sent), 2)
        monitor.run_once({}, self.state, 1000 + 6 * 3600 + 600, self.sender)
        self.assertEqual(len(self.sent), 3)
        self.assertIn('Восстановлено', self.sent[2][0])
        monitor.run_once({}, self.state, 1000 + 6 * 3600 + 1200, self.sender)
        self.assertEqual(len(self.sent), 3, 'recovery is said once')

    def test_a_new_problem_writes_at_once_and_others_keep_their_clock(self):
        monitor.run_once({'disk': 'a'}, self.state, 1000, self.sender)
        monitor.run_once({'disk': 'a', 'api': 'b'}, self.state, 1600, self.sender)
        self.assertEqual(len(self.sent), 2)
        self.assertEqual(self.sent[1][1], 'b')

    def test_a_letter_that_failed_goes_out_on_the_next_run(self):
        def broken(subject, body):
            raise OSError('smtp down')
        self.assertEqual(monitor.run_once({'disk': 'a'}, self.state, 1000, broken), 1)
        self.assertEqual(monitor.run_once({'disk': 'a'}, self.state, 1600, self.sender), 0)
        self.assertEqual(len(self.sent), 1)
        monitor.run_once({}, self.state, 2200, broken)
        monitor.run_once({}, self.state, 2800, self.sender)
        self.assertIn('Восстановлено', self.sent[-1][0])

    def test_a_damaged_state_file_is_a_fresh_start(self):
        self.state.parent.mkdir()
        self.state.write_text('{not json')
        monitor.run_once({'disk': 'a'}, self.state, 1000, self.sender)
        self.assertEqual(len(self.sent), 1)


class Mail(unittest.TestCase):
    def test_settings_reach_smtp_and_the_password_stays_out_of_the_letter(self):
        log = {}

        class Server:
            def __init__(self, host, port, timeout):
                log['address'] = (host, port)

            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

            def starttls(self, context):
                log['tls'] = True

            def login(self, user, password):
                log['login'] = (user, password)

            def send_message(self, message):
                log['message'] = message
        monitor.send('s', 'b', {'MONITOR_SMTP_HOST': 'mail', 'MONITOR_SMTP_USER': 'u', 'MONITOR_SMTP_PASSWORD': 'pw', 'MONITOR_TO': 'o@x'}, Server)
        self.assertEqual(log['address'], ('mail', 587))
        self.assertTrue(log['tls'])
        self.assertEqual(log['login'], ('u', 'pw'))
        self.assertEqual(log['message']['To'], 'o@x')
        self.assertNotIn('pw', log['message'].as_string())

    def test_no_settings_is_an_error_and_not_silence(self):
        with self.assertRaises(RuntimeError):
            monitor.send('s', 'b', {})


class Units(unittest.TestCase):
    def test_nothing_secret_in_the_repo_files(self):
        deploy = Path(__file__).parent / 'deploy'
        example = (deploy / 'monitor.env.example').read_text(encoding='utf8')
        for line in example.splitlines():
            if line.startswith(('MONITOR_SMTP_PASSWORD', 'MONITOR_FAL_ADMIN_KEY')):
                self.assertEqual(line.split('=', 1)[1], '')
        timer = (deploy / 'wardrobe-monitor.timer').read_text()
        self.assertIn('OnUnitActiveSec=10min', timer)
        self.assertIn('EnvironmentFile=/etc/wardrobe-monitor.env', (deploy / 'wardrobe-monitor.service').read_text())


if __name__ == '__main__':
    unittest.main()
