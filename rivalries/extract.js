#!/usr/bin/env node
// Takes the league data out of the published pages into one small file, rivalries/data.js.
// Run after each rebuild of history.html:   node rivalries/extract.js
// No packages. Same input gives the same bytes. On anything unexpected it stops with a reason and leaves the old file alone.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'data.js');

function fail(msg) { throw new Error(msg); }
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const cents = x => Math.round(x * 100);

function extract() {
  const m = read('history.html').match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) fail('history.html: the data block <script id="data"> is not there');
  const D = JSON.parse(m[1]), L = D.lg;
  for (const k of ['current', 'lines', 'elo', 'br']) if (!L || !L[k]) fail(`history.html: lg.${k} is missing`);
  const im = read('index.html').match(/^const DATASETS = (\[.*\]);\s*$/m), sm = read('index.html').match(/^const SEASONS = (\[.*\]);\s*$/m);
  if (!im || !sm) fail('index.html: DATASETS or SEASONS is not there');
  const chart = JSON.parse(im[1]), chartYears = JSON.parse(sm[1]);

  // managers that ever had a season; the page's own short and full names
  const ids = Object.keys(L.lines).map(Number).sort((a, b) => a - b);
  const managers = {};
  for (const id of ids) managers[id] = [D.mg[id].s, D.mg[id].f, L.current.includes(id) ? 1 : 0];

  // seasons and games. kind: R regular, Q/S/F bracket, P placement (3 = game for third place)
  const seasons = [], games = [], kindOf = {QF: 'Q', SF: 'S', F: 'F'};
  for (const s of D.seasons) {
    const reg = s.games.filter(g => g[5] === 'regular');
    const weeks = new Set(reg.map(g => g[0]));
    let done = reg.length === s.n / 2 * s.reg;
    for (let w = 1; w <= s.reg; w++) if (!weeks.has(w)) done = false;
    seasons.push([s.y, s.n, s.reg, s.fmt, done ? 1 : 0]);
    const br = (L.br[s.y] || []).slice(), key = (w, a, b) => [w, Math.min(a, b), Math.max(a, b)].join();
    const inBracket = new Map(br.map(b => [key(b[1], b[2], b[3]), b]));
    const semiLosers = br.filter(b => b[0] === 'SF').map(b => b[6] === b[2] ? b[3] : b[2]);
    for (const g of s.games) {
      const [w, a, sa, b, sb, type] = g;
      if (![w, a, sa, b, sb].every(Number.isFinite)) fail(`${s.y} week ${w}: a game has no complete score: ${JSON.stringify(g)}`);
      if (!managers[a] || !managers[b]) fail(`${s.y} week ${w}: unknown manager in ${JSON.stringify(g)}`);
      const x = inBracket.get(key(w, a, b));
      if (type === 'regular') { games.push([s.y, w, 'R', a, cents(sa), b, cents(sb)]); continue; }
      if (x) {
        inBracket.delete(key(w, a, b));
        const same = x[2] === a ? [x[4], x[5]] : [x[5], x[4]];
        if (cents(same[0]) !== cents(sa) || cents(same[1]) !== cents(sb)) fail(`${s.y} week ${w}: the bracket and the game list give different scores`);
        if (cents(sa) !== cents(sb) && x[6] !== (sa > sb ? a : b)) fail(`${s.y} week ${w}: the bracket's winner has the lower score`);
        games.push([s.y, w, kindOf[x[0]] || fail(`unknown round ${x[0]}`), a, cents(sa), b, cents(sb), Math.round((x[2] === a ? x[7] : 1 - x[7]) * 1000)]);
      } else {
        const third = semiLosers.length === 2 && semiLosers.includes(a) && semiLosers.includes(b);
        games.push([s.y, w, third ? '3' : 'P', a, cents(sa), b, cents(sb)]);
      }
    }
    if (inBracket.size) fail(`${s.y}: ${inBracket.size} bracket game(s) are not in the season's game list`);
  }
  games.sort((p, q) => p[0] - q[0] || p[1] - q[1] || Math.min(p[3], p[5]) - Math.min(q[3], q[5]));

  // ratings after each regular week. A season can stand in history.html twice with different values;
  // the right series is the one that ends on index.html's value for that season.
  const known = new Set(chart.map(d => d.label));
  const nameless = L.current.filter(id => !known.has(D.mg[id].f)), strangers = chart.filter(d => !ids.some(id => D.mg[id].f === d.label));
  const chartFor = {};
  for (const d of chart) { const id = L.current.find(i => D.mg[i].f === d.label); if (id) chartFor[id] = d.data; }
  if (nameless.length === 1 && strangers.length === 1) chartFor[nameless[0]] = strangers[0].data;
  const elo = {}, notes = [];
  for (const id of ids) {
    elo[id] = {};
    const series = {};
    for (const [y, w, r] of L.elo[id] || []) {
      const list = series[y] = series[y] || [[]];
      if (w <= list[list.length - 1].length) list.push([]);
      const cur = list[list.length - 1];
      if (w !== cur.length + 1) fail(`${managers[id][1]} ${y}: rating for week ${cur.length + 1} is missing`);
      cur.push(r);
    }
    for (const y of Object.keys(series)) {
      let cand = series[y];
      if (cand.length > 1 && cand.some(c => c.join() !== cand[0].join())) {
        const end = (chartFor[id] || [])[chartYears.indexOf(+y)];
        const n = cand.length;
        cand = cand.filter(c => end != null && Math.abs(c[c.length - 1] - end) <= 0.51);
        if (!cand.length) fail(`${managers[id][1]} ${y}: ${n} different rating series and none ends on index.html's value ${end}`);
        notes.push(y);
      }
      elo[id][y] = cand[0];
    }
  }

  // season lines, checked against the games
  const lines = {};
  for (const id of ids) lines[id] = L.lines[id].map(l => {
    let w = 0, t = 0, n = 0;
    for (const g of games) if (g[0] === l.y && g[2] === 'R' && (g[3] === id || g[5] === id)) {
      const mine = g[3] === id ? g[4] : g[6], his = g[3] === id ? g[6] : g[4];
      n++; if (mine > his) w++; else if (mine === his) t++;
    }
    if (l.w !== w || l.t !== t || l.w + l.l + l.t !== n) fail(`${managers[id][1]} ${l.y}: the season line says ${l.w}-${l.l}-${l.t}, the games say ${w}-${n - w - t}-${t}`);
    if ((elo[id][l.y] || []).length < n) fail(`${managers[id][1]} ${l.y}: ${n} games but ${(elo[id][l.y] || []).length} weekly ratings`);
    return [l.y, l.rank == null ? 0 : l.rank, l.res, l.seed == null ? 0 : l.seed, l.team || ''];
  });

  const last = games.length ? games[games.length - 1] : fail('no games');
  // scores the commissioner changed by hand, as the history page lists them: [year, week, manager, change]
  const adjusted = ((L.verify || {}).adjusted || []).map(([y, w, m, raw, plus, final]) => {
    const g = games.find(g => g[0] === y && g[1] === w && (g[3] === m || g[5] === m));
    if (!g || (g[3] === m ? g[4] : g[6]) !== cents(final) || cents(raw) + cents(plus) !== cents(final)) fail(`${y} week ${w}: the adjusted score of ${managers[m][1]} does not fit the game`);
    return [y, w, m, cents(plus)];
  });
  const data = {v: 1, through: [last[0], last[1]], managers, seasons, games, elo, lines, adjusted};
  return {data, notes: [...new Set(notes)]};
}

function serialise(data) {
  const s = JSON.stringify(data).replace(/</g, '\\u003c').replace(/,"(managers|seasons|games|elo|lines|adjusted)":/g, ',\n"$1":').replace(/\],\[(20\d\d,1,"R")/g, '],\n[$1');
  return `// Made by rivalries/extract.js from history.html and index.html. Do not edit by hand.\n(function (d) { if (typeof module === 'object' && module.exports) module.exports = d; else window.RIVALRY_DATA = d; })(\n${s}\n);\n`;
}

if (require.main === module) {
  try {
    const {data, notes} = extract(), text = serialise(data);
    fs.writeFileSync(OUT + '.new', text);
    fs.renameSync(OUT + '.new', OUT);
    const c = k => data.games.filter(g => k.includes(g[2])).length;
    console.log(`rivalries/data.js: ${Buffer.byteLength(text)} bytes, ${Object.keys(data.managers).length} managers, ${data.seasons.length} seasons (${data.seasons[0][0]}-${data.through[0]}), ` +
      `${c('R')} regular + ${c('QSF')} bracket + ${c('P3')} placement games, through ${data.through[0]} week ${data.through[1]}`);
    if (notes.length) console.log(`note: history.html holds the ratings of ${notes.join(', ')} more than once with different values; took the series that ends on index.html's value`);
  } catch (e) { console.error('extract: ' + e.message + '\nrivalries/data.js was not changed.'); process.exitCode = 1; }
}
module.exports = {extract, serialise};
