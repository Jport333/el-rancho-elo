#!/usr/bin/env node
// Prints every record and every pair as JSON, in the form given in DEFINITIONS.md, from what the page itself uses.
//   node rivalries/dump.js [file]
'use strict';
const C = require('./core.js'), L = C.load(require('./data.js'));
const P = g => `${g.y}-W${g.w}`, r = (x, d) => { const v = +(+x).toFixed(d); return v === 0 ? 0 : v; }, pts = x => r(x / 100, 2);
const game = g => g.win ? `${P(g)}:${g.win}>${g.lose}` : `${P(g)}:${Math.min(g.a, g.b)}=${Math.max(g.a, g.b)}`;
const span = x => `${P(x.from)}..${P(x.to)}`;
const VALUE = {season_luckiest: x => r(x, 2), season_unluckiest: x => r(x, 2), season_best_rating: x => r(x, 1), season_worst_rating: x => r(x, 1), upset_regular: x => r(x, 1), upset_playoff: x => r(x, 1)};
const HOLD = {season: s => `${s.m}@${s.y}`, game, streak: x => `${x.m}:${span(x)}`, streakpair: x => `${x.m}>${x.o}:${span(x)}`, week: x => `${x.m}@${P(x)}`,
  side: x => `${P(x.g)}:${x.m}/${C.other(x.g, x.m)}`, count: x => `${x.m}`, pair: p => `${p.a}-${p.b}`};
const records = {}, R = C.records(L);
for (const k of Object.keys(R)) {
  const e = R[k], hold = k === 'pair_lopsided' ? p => `${p.a}>${p.b}` : HOLD[e.kind];
  const val = VALUE[k] || (L.edge && k.startsWith('rating_') ? x => r(x, 1) : 0) || (k.startsWith('game_') ? pts : x => r(x, 4));
  records[k] = {value: e.value == null ? null : val(e.value), holders: e.holders.map(hold).sort()};
}
const pairs = {};
for (const a of L.ids) for (const b of L.ids) if (a < b) {
  const p = C.pair(L, a, b), st = s => ({n: s.n, spans: s.n ? s.runs.map(span) : []}), g = e => e.holders;
  pairs[`${a}-${b}`] = {reg: p.reg, po: p.po, placement: p.placement, points: p.points.map(pts),
    closest: g(p.closest).length ? {margin: pts(p.closest.value), games: g(p.closest).map(P)} : null,
    biggest: g(p.biggest).length ? {margin: pts(p.biggest.value), games: g(p.biggest).map(game)} : null,
    streakA: st(p.streakA), streakB: st(p.streakB), current: {who: p.current.who || null, n: p.current.n},
    fav: {A: p.favA, B: p.favB, none: p.noFav}, upset: g(p.upset).length ? {gap: p.upset.value, games: g(p.upset).map(game)} : null, higher: p.higher};
}
const text = JSON.stringify({records, pairs}, null, 1);
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], text); else process.stdout.write(text + '\n');
