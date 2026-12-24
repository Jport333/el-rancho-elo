#!/usr/bin/env node
// Weeks that have not happened yet, played on a copy in the temp folder: the extractor and the arithmetic must cope or stop with a reason.
//   node rivalries/check/future.js [folder to keep the copies in]
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), {spawnSync} = require('child_process');
const root = path.resolve(__dirname, '..', '..'), keep = process.argv[2] && path.resolve(process.argv[2]);
const tmp = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'rivalries-')), RE = /(<script id="data" type="application\/json">)([\s\S]*?)(<\/script>)/;
const page = fs.readFileSync(path.join(root, 'history.html'), 'utf8'), json = page.match(RE)[2], index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function world(name, change, stops) {
  const D = JSON.parse(json), dir = path.join(tmp, name), ix = {text: index}; change(D, D.lg, ix);
  fs.mkdirSync(path.join(dir, 'rivalries'), {recursive: true});
  const text = JSON.stringify(D).replace(/</g, '\\u003c');
  fs.writeFileSync(path.join(dir, 'history.html'), page.replace(RE, (m, a, b, c) => a + text + c)); fs.writeFileSync(path.join(dir, 'index.html'), ix.text);
  for (const f of ['extract.js', 'core.js', 'dump.js', 'page.js']) fs.copyFileSync(path.join(root, 'rivalries', f), path.join(dir, 'rivalries', f));
  fs.copyFileSync(path.join(root, 'rivalries.html'), path.join(dir, 'rivalries.html'));
  const run = f => spawnSync(process.execPath, [path.join(dir, 'rivalries', f)], {encoding: 'utf8', maxBuffer: 1 << 28}), x = run('extract.js');
  if (stops) { assert.strictEqual(x.status, 1, name); assert(stops.test(x.stderr), `${name}: ${x.stderr}`); console.log(`ok  ${name}: stops, "${x.stderr.split('\n')[0]}"`); return; }
  assert.strictEqual(x.status, 0, `${name}: ${x.stderr}`);
  const d = run('dump.js'); assert.strictEqual(d.status, 0, `${name}: ${d.stderr}`);
  console.log(`ok  ${name}`); return Object.assign({data: require(path.join(dir, 'rivalries', 'data.js'))}, JSON.parse(d.stdout));
}
const s26 = D => D.seasons.find(s => s.y === 2026), line = (L, m, y) => L.lines[m].find(l => l.y === y);
function semis(D, L) {
  s26(D).games.push([16, 8, 130, 7, 120.5, 'playoff_sf'], [16, 18, 99, 19, 140, 'playoff_sf']);
  L.br['2026'].push(['SF', 16, 8, 7, 130, 120.5, 8, 0.5], ['SF', 16, 18, 19, 99, 140, 19, 0.5]);
}
function next(D, L, weeks, perWeek, rated) {          // season 2027
  const ms = L.current.slice(), games = [];
  for (let w = 1; w <= weeks; w++) for (let i = 0; i < (w === weeks ? perWeek : 6); i++) { const r = ms.slice(1); for (let k = 0; k < w; k++) r.push(r.shift()); const c = [ms[0], ...r]; games.push([w, c[i], 100 + w + i, c[11 - i], 90 + w * 2, 'regular']); }
  D.seasons.push(Object.assign({}, s26(D), {y: 2027, games}));
  for (const m of ms) {
    let w = 0, l = 0, t = 0; for (const g of games) if (g[1] === m || g[3] === m) { const d = (g[2] - g[4]) * (g[1] === m ? 1 : -1); if (d > 0) w++; else if (d < 0) l++; else t++; }
    L.lines[m].push({y: 2027, rank: null, w, l, t, pf: 0, pa: 0, xw: null, luck: null, res: 'In progress', seed: null, team: 'x'});
    L.elo[m] = L.elo[m].filter((e, i, a) => a.findIndex(f => f[0] === e[0] && f[1] === e[1]) === i);
    for (let k = 1; k <= rated; k++) L.elo[m].push([2027, k, 1500 + m]);
  }
}
let r;
r = world('week-16', semis); assert.strictEqual(r.data.through.join(), '2026,16');
r = world('week-17', (D, L) => { semis(D, L); s26(D).games.push([17, 8, 150, 19, 100, 'championship'], [17, 7, 90, 18, 95, 'third_place']); L.br['2026'].push(['F', 17, 8, 19, 150, 100, 8, 0.5]); line(L, 8, 2026).res = 'Champion'; line(L, 19, 2026).res = 'Runner-up'; line(L, 7, 2026).res = line(L, 18, 2026).res = 'Semifinal'; });
assert.strictEqual(r.data.games.filter(g => g[0] === 2026 && g[2] === '3').length, 1);
r = world('level-playoff-game', (D, L) => { const g = s26(D).games.find(g => g[0] === 15 && g[1] === 8), b = L.br['2026'].find(b => b[2] === 8); g[4] = g[2]; b[5] = b[4]; b[6] = 8; }); assert.deepStrictEqual(r.pairs['8-9'].po, [1, 0]);
world('bracket-behind', (D, L) => { const b = L.br['2026'].slice(); semis(D, L); L.br['2026'] = b; }, /not yet in the bracket table/);
world('bracket-ahead', (D, L) => { L.br['2026'].push(['SF', 16, 8, 7, null, null, null, 0.5]); });
world('manager-left', (D, L, ix) => { L.current = L.current.filter(m => m !== 3); ix.text = ix.text.replace(/\{"label": "Eliot Wall"[^{}]*\}, /g, ''); assert(!ix.text.includes('Eliot')); });
r = world('name-spelled-two-ways', D => { D.mg['19'].f = 'Laurel Other'; }); assert(!Number.isInteger(r.data.elo['19']['2026'][0]));
r = world('preseason', (D, L) => next(D, L, 0, 0, 0)); assert.strictEqual(r.data.seasons[16][4], 0);
world('week-1', (D, L) => next(D, L, 1, 6, 1));
r = world('half-a-week', (D, L) => next(D, L, 7, 3, 7)); assert.strictEqual(r.records.season_best_record.holders.some(h => h.endsWith('2027')), false);
world('ratings-one-week-late', (D, L) => next(D, L, 7, 6, 6));
world('ratings-two-weeks-late', (D, L) => next(D, L, 7, 6, 5), /7 games but 5 weekly ratings/);
world('same-short-name', D => { D.mg['19'].s = 'Jerry'; });
if (!keep) fs.rmSync(tmp, {recursive: true, force: true});
console.log('PASS');
