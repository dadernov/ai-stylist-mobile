// Runs every tests/*.cjs in its own process, two at a time, and prints the output of the ones that fail.
// `node tests/run.cjs board layers` runs only those. The browser checks need a running app, so they are run by hand.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const BY_HAND = ['run.cjs', 'audit-ui.cjs', 'cors-smoke.cjs'];
const only = process.argv.slice(2);
const queue = fs.readdirSync(__dirname).filter(file => file.endsWith('.cjs') && !BY_HAND.includes(file))
  .filter(file => !only.length || only.includes(file.replace(/\.cjs$/, '')));
const total = queue.length;
let failed = 0;

const run = file => new Promise(done => {
  let output = '';
  const child = spawn(process.execPath, [path.join(__dirname, file)], { cwd: path.join(__dirname, '..') });
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  child.on('close', code => {
    if (code) { failed += 1; console.log(`FAIL ${file}\n${output}`); }
    done();
  });
});

async function worker() {
  for (let file = queue.shift(); file; file = queue.shift()) await run(file);
}

Promise.all([worker(), worker()]).then(() => {
  console.log(failed ? `${failed} of ${total} test files failed` : `All ${total} test files passed`);
  process.exitCode = failed ? 1 : 0;
});
