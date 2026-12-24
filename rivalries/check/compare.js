#!/usr/bin/env node
// Compares the page's numbers (dump.js) with the independent program (independent.py): every record, thirty random pairs, then all pairs.
//   node rivalries/check/compare.js [seed]        Python: python3, python or py is found by itself, or set PYTHON
'use strict';
const {spawnSync} = require('child_process'), path = require('path');
const root = path.resolve(__dirname, '..', '..');
const run = (cmd, args) => spawnSync(cmd, args, {cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env: Object.assign({}, process.env, {PYTHONIOENCODING: 'utf-8'})});
const get = (cmd, args, name) => { const r = run(cmd, args); if (r.status !== 0) { console.error(`${name} failed: ${r.error || r.stderr}`); process.exit(2); } return JSON.parse(r.stdout); };
const py = [process.env.PYTHON, 'python3', 'python', 'py'].filter(Boolean).find(c => run(c, ['--version']).status === 0);
if (!py) { console.error('Python 3 was not found'); process.exit(2); }

// is data.js what the pages hold now?
const {extract, serialise} = require('../extract.js');
const fresh = serialise(extract().data) === require('fs').readFileSync(path.join(root, 'rivalries', 'data.js'), 'utf8').replace(/\r\n/g, '\n');

const mine = get(process.execPath, [path.join('rivalries', 'dump.js')], 'dump.js'), other = get(py, [path.join('rivalries', 'check', 'independent.py')], 'independent.py');
let numbers = 0; const bad = [];
function same(a, b, at) {
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) same(a[k], b[k], `${at}.${k}`);
    return;
  }
  numbers++;
  if (!(a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9))) bad.push(`${at}: page ${JSON.stringify(a)}, independent ${JSON.stringify(b)}`);
}
const step = (label, f) => { const n = numbers, b = bad.length; const c = f(); console.log(`${label}: ${c} compared, ${numbers - n} values, ${bad.length - b} different`); };
const seed = process.argv[2] ? Number(process.argv[2]) >>> 0 : Date.now() >>> 0; let x = seed || 1;
const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
step('records', () => { same(mine.records, other.records, 'records'); return Object.keys(mine.records).length; });
const keys = Object.keys(mine.pairs), pool = keys.slice(), pick = [];
while (pick.length < 30 && pool.length) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
step(`random pairs (seed ${seed}: ${pick.join(' ')})`, () => { pick.forEach(k => same(mine.pairs[k], other.pairs[k], k)); return pick.length; });
step('all pairs', () => { same(mine.pairs, other.pairs, 'pairs'); return keys.length; });
console.log(`data.js is ${fresh ? 'up to date with the pages' : 'OUT OF DATE: run node rivalries/extract.js'}`);
bad.slice(0, 40).forEach(b => console.log('  ' + b));
console.log(bad.length || !fresh ? 'FAIL' : 'PASS');
process.exitCode = bad.length || !fresh ? 1 : 0;
