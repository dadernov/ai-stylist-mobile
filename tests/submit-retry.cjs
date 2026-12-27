// The owner's try-on of 2026-12-24: the photos stalled half way (1.9 MB, then silence), the app waited 90 s on the one
// request, never tried again, and the window said the server had not found the try-on. A send that stalls is tried again
// by itself, under the same id; a look that never left says so, and is sent again from the «Нет сети» screen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = require.extensions['.tsx'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false, jsx: ts.JsxEmit.ReactJSX }, fileName: filename
}).outputText, filename);
const stubs = {
  '@react-native-async-storage/async-storage': { default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } },
  'expo-secure-store': {}, 'react-native': { Platform: { OS: 'ios' } }, 'expo-file-system/legacy': {}, 'expo-file-system': {},
  'expo-image-manipulator': {}, 'expo-crypto': {}
};
const load = Module._load;
Module._load = (request, parent, main) => request in stubs ? stubs[request] : load(request, parent, main);
const src = file => require(path.join(__dirname, '../src', file));
src('constants/i18n.tsx').setActiveLang('ru');
const { sendUntilHeard, SUBMIT_ATTEMPTS_MS } = src('services/submit.ts');
const { SUBMIT_TIMEOUT_MS } = src('services/tryOnJobs.ts');
const { ApiError } = src('services/http.ts');
const { failureKind } = src('domain/tryOnFailure.ts');
const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const notFound = async () => { throw new ApiError('Примерка не найдена.', 404); };
const stalled = () => new ApiError('Сервер не ответил вовремя. Проверь соединение и попробуй ещё раз.');
const pause = async () => {};

(async () => {
  {
    const waits = [], tries = [];
    const answer = await sendUntilHeard({ send: async ms => { waits.push(ms); if (waits.length < 2) throw stalled(); return { status: 'processing' }; },
      check: notFound, onRetry: attempt => tries.push(attempt), pause });
    assert.equal(answer.status, 'processing', 'the second try goes through');
    assert.deepEqual(waits, SUBMIT_ATTEMPTS_MS.slice(0, 2));
    assert.deepEqual(tries, [2], 'the window is told it is being sent again');
    assert.ok(SUBMIT_ATTEMPTS_MS[0] <= 30000, 'a stalled first try is given up within half a minute, not 90 s');
    assert.ok(SUBMIT_ATTEMPTS_MS.every((ms, at, all) => !at || ms >= all[at - 1]), 'a slow network gets longer each time');
    console.log('PASS: a stalled send is tried again by itself');
  }
  {
    // The photos did arrive, only the answer was lost: nothing is uploaded twice.
    let sends = 0;
    const answer = await sendUntilHeard({ send: async () => { sends += 1; throw stalled(); }, check: async () => ({ status: 'processing', jobId: 'x' }), pause });
    assert.equal(answer.jobId, 'x');
    assert.equal(sends, 1);
    console.log('PASS: a look the server already has is not uploaded again');
  }
  {
    // A refusal is an answer: never repeated. 408/502/503/504 are the way there, not the server's word.
    for (const status of [401, 409, 422, 429, 500]) {
      let sends = 0;
      await assert.rejects(sendUntilHeard({ send: async () => { sends += 1; throw new ApiError('Нет', status); }, check: notFound, pause }), { status });
      assert.equal(sends, 1, `${status} is not sent again`);
    }
    for (const status of [408, 502, 503, 504]) {
      let sends = 0;
      await assert.rejects(sendUntilHeard({ send: async () => { sends += 1; throw new ApiError('Нет', status); }, check: notFound, pause }));
      assert.equal(sends, SUBMIT_ATTEMPTS_MS.length, `${status} is sent again`);
    }
    // What the server refused while being asked about it is the answer too.
    await assert.rejects(sendUntilHeard({ send: async () => { throw stalled(); }, check: async () => { throw new ApiError('Это фото не подходит: не видно стоп.', 200); }, pause }), /не видно стоп/);
    console.log('PASS: refusals are not repeated, broken connections are');
  }
  {
    let sends = 0;
    const error = await sendUntilHeard({ send: async () => { sends += 1; throw new ApiError('', 408); }, check: async () => { throw new Error('Network request failed'); }, pause }).catch(problem => problem);
    assert.equal(sends, SUBMIT_ATTEMPTS_MS.length);
    assert.equal(error.status, undefined, 'the journal keeps it to be sent again, not as a refusal');
    assert.equal(failureKind({ status: 'retry', error: error.message }), 'offline', 'the window says «Нет сети» and sends it again by itself');
    const budget = SUBMIT_ATTEMPTS_MS.reduce((sum, ms) => sum + ms, 0);
    assert.ok(SUBMIT_TIMEOUT_MS > budget + 20000, 'the journal does not give up before the last try');
    console.log('PASS: when nothing gets through the window says so');
  }
  assert.match(read('services/ai.ts'), /sendUntilHeard\(/, 'a try-on is sent this way');
  console.log('PASS: the try-on uses it');
})().catch(error => { console.error(error); process.exitCode = 1; });
