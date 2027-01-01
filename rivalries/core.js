// All the arithmetic of rivalries.html. The page and rivalries/dump.js use this same file. No DOM in here.
// What each number means: rivalries/DEFINITIONS.md
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RivalryCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EPS = 1e-9;
  const COUNTED = {R: 1, Q: 1, S: 1, F: 1};

  // data.js -> game objects with the ratings before the game. Scores stay in hundredths, so ties are exact.
  function load(data) {
    const season = {}, line = {}, ids = Object.keys(data.managers).map(Number);
    for (const [y, n, reg, fmt, done] of data.seasons) season[y] = {y, n, reg, fmt, done: !!done, r: [], weeks: {}};
    for (const m of ids) { line[m] = {}; for (const [y, rank, res, seed, team] of data.lines[m]) line[m][y] = {m, y, rank, res, seed, team}; }
    const edge = data.scale === 'edge', start = edge ? 0 : 1500;     // an Edge starts at 0
    const before = (m, y, w, kind) => {
      const e = data.elo[m][y] || [];
      if (kind === 'R') return w === 1 ? start : e[w - 2];
      return e[season[y].reg - 1];
    };
    const games = data.games.map(([y, w, k, a, sa, b, sb, through]) => {
      const g = {y, w, k, a, b, sa, sb, counted: !!COUNTED[k], margin: Math.abs(sa - sb), win: sa > sb ? a : sb > sa ? b : through || 0};   // through: who went on after level playoff scores
      g.lose = g.win ? (g.win === a ? b : a) : 0;
      if (g.counted) {
        g.ea = before(a, y, w, k); g.eb = before(b, y, w, k);
        g.gap = Math.round(Math.abs(g.ea - g.eb) * 10) / 10;
        g.fav = g.ea > g.eb ? a : g.eb > g.ea ? b : 0;
        g.upset = !!(g.win && g.fav && g.win !== g.fav);
      }
      return g;
    });
    const L = {data, edge, start, ids, season, line, games, counted: games.filter(g => g.counted), regular: games.filter(g => g.k === 'R')};
    seasonsOf(L);
    return L;
  }
  const score = (g, m) => m === g.a ? g.sa : g.sb;
  const other = (g, m) => m === g.a ? g.b : g.a;
  const rating = (g, m) => m === g.a ? g.ea : g.eb;

  // one row per manager and season: record, points, expected wins, luck, rating at the end
  function seasonsOf(L) {
    const by = {};
    for (const g of L.regular) for (const m of [g.a, g.b]) {
      const s = by[m + '@' + g.y] = by[m + '@' + g.y] || {m, y: g.y, w: 0, l: 0, t: 0, pf: 0, xw: 0, games: []};
      s.games.push(g); s.pf += score(g, m);
      if (!g.win) s.t++; else if (g.win === m) s.w++; else s.l++;
      const wk = L.season[g.y].weeks; (wk[g.w] = wk[g.w] || []).push(score(g, m));
    }
    L.rows = Object.values(by);
    for (const s of L.rows) {
      const S = L.season[s.y], e = L.data.elo[s.m][s.y] || [];
      for (const g of s.games) {
        const all = S.weeks[g.w], mine = score(g, s.m);
        let beat = -0.5;                                    // the list holds the manager's own score once
        for (const x of all) beat += x < mine ? 1 : x === mine ? 0.5 : 0;
        s.xw += beat / (all.length - 1);
      }
      s.n = s.w + s.l + s.t; s.pct = (s.w + s.t / 2) / s.n; s.luck = s.w + s.t / 2 - s.xw;
      s.elo = e[e.length - 1]; s.done = S.done;
      Object.assign(s, {res: L.line[s.m][s.y].res, rank: L.line[s.m][s.y].rank, team: L.line[s.m][s.y].team});
      S.r.push(s);
    }
    for (const S of Object.values(L.season)) {
      const mean = S.r.reduce((x, s) => x + s.pf, 0) / (S.r.length || 1);
      for (const s of S.r) s.rel = s.pf / mean;
    }
  }

  // runs of true in a list of results: 1 yes, 0 no. Returns every run as [first, last, length]
  function runs(list, yes) {
    const out = []; let from = -1;
    list.forEach((x, i) => {
      if (yes(x)) { if (from < 0) from = i; if (i === list.length - 1 || !yes(list[i + 1])) { out.push({from: list[from], to: x, n: i - from + 1, games: list.slice(from, i + 1)}); from = -1; } }
    });
    return out;
  }

  // the holders of the largest (dir 1) or smallest (dir -1) value, all of them when tied, and those next in line
  function rank(items, val, dir) {
    const s = items.map((x, i) => ({x, v: val(x), i})).sort((p, q) => Math.abs(p.v - q.v) < EPS ? p.i - q.i : (q.v - p.v) * dir);
    if (!s.length) return {value: null, holders: [], next: []};
    const top = s.filter(e => Math.abs(e.v - s[0].v) < EPS), rest = s.slice(top.length);
    let next = rest.slice(0, Math.max(0, 5 - top.length));
    if (next.length) { const v = next[next.length - 1].v; next = rest.filter((e, i) => i < next.length || Math.abs(e.v - v) < EPS); }
    return {value: s[0].v, holders: top.map(e => e.x), next: next.map(e => ({item: e.x, value: e.v}))};
  }

  // who finished higher: by final place, or by how far they came when a place is not recorded
  const STEP = ['Champion', 'Runner-up', 'Semifinal', 'Quarterfinal', 'Missed'];
  const finished = (L, y) => L.ids.some(m => L.line[m][y] && L.line[m][y].res === 'Champion');
  const order = (x, z) => x.rank && z.rank ? x.rank - z.rank : STEP.includes(x.res) && STEP.includes(z.res) ? STEP.indexOf(x.res) - STEP.indexOf(z.res) : 0;

  // the word each manager has in an address; a second manager with the same short name gets the number too
  function slugs(data) {
    const out = {}, used = new Set(['records']);
    for (const m of Object.keys(data.managers).map(Number)) {
      let s = data.managers[m][0].toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!s || used.has(s)) s += m;
      out[m] = s; used.add(s);
    }
    return out;
  }

  function pair(L, a, b) {
    const all = L.games.filter(g => (g.a === a && g.b === b) || (g.a === b && g.b === a));
    const c = all.filter(g => g.counted), wins = (list, m) => list.filter(g => g.win === m).length, ties = list => list.filter(g => !g.win).length;
    const reg = c.filter(g => g.k === 'R'), po = c.filter(g => g.k !== 'R'), pl = all.filter(g => !g.counted);
    const best = m => { const r = runs(c, g => g.win === m); const n = Math.max(0, ...r.map(x => x.n)); return {n, runs: r.filter(x => x.n === n)}; };
    const lastG = c[c.length - 1], cur = {who: 0, n: 0};
    if (lastG && lastG.win) { cur.who = lastG.win; for (let i = c.length - 1; i >= 0 && c[i].win === cur.who; i--) cur.n++; }
    const fav = m => { const f = c.filter(g => g.fav === m); return [wins(f, m), f.filter(g => g.win && g.win !== m).length, ties(f)]; };
    const higher = [0, 0], together = [], unordered = [];
    for (const y of Object.keys(L.line[a]).map(Number)) if (L.line[b][y]) {
      const x = L.line[a][y], z = L.line[b][y]; together.push(y);
      const o = finished(L, y) ? order(x, z) : 0;
      if (o) higher[o < 0 ? 0 : 1]++; else unordered.push(y);
    }
    const decided = c.filter(g => g.margin);
    return {a, b, all, counted: c, reg: [wins(reg, a), wins(reg, b), ties(reg)], po: [wins(po, a), wins(po, b)], placement: [wins(pl, a), wins(pl, b), ties(pl)],
      total: [wins(c, a), wins(c, b), ties(c)], points: [c.reduce((s, g) => s + score(g, a), 0), c.reduce((s, g) => s + score(g, b), 0)],
      closest: rank(c, g => g.margin, -1), biggest: rank(decided, g => g.margin, 1),
      streakA: best(a), streakB: best(b), current: cur, favA: fav(a), favB: fav(b), noFav: c.filter(g => !g.fav).length,
      upsets: c.filter(g => g.upset), upset: rank(c.filter(g => g.upset), g => g.gap, 1), higher, together, unordered};
  }

  function records(L) {
    const R = {}, done = L.rows.filter(s => s.done), dec = L.counted.filter(g => g.win);
    const sides = L.counted.flatMap(g => [{g, m: g.a, s: g.sa}, {g, m: g.b, s: g.sb}]);
    const S = (k, list, f, dir) => { R[k] = Object.assign({kind: 'season'}, rank(list, f, dir)); };
    const G = (k, list, f, dir) => { R[k] = Object.assign({kind: 'game'}, rank(list, f, dir)); };
    S('season_best_record', done, s => s.pct, 1); S('season_worst_record', done, s => s.pct, -1);
    S('season_best_scoring', done, s => s.rel, 1); S('season_worst_scoring', done, s => s.rel, -1);
    S('season_best_rating', done, s => s.elo, 1); S('season_worst_rating', done, s => s.elo, -1);
    S('season_luckiest', done, s => s.luck, 1); S('season_unluckiest', done, s => s.luck, -1);
    S('champion_worst_record', done.filter(s => s.res === 'Champion'), s => s.pct, -1);
    S('missed_best_record', done.filter(s => s.res === 'Missed'), s => s.pct, 1);

    const long = {w: [], l: [], ws: [], ls: []}, over = [];
    const tag = m => r => Object.assign({m}, r);
    for (const m of L.ids) {
      const mine = L.regular.filter(g => g.a === m || g.b === m), won = g => g.win === m, lost = g => g.lose === m;
      long.w.push(...runs(mine, won).map(tag(m))); long.l.push(...runs(mine, lost).map(tag(m)));
      for (const y of Object.keys(L.line[m]).map(Number)) {
        const one = mine.filter(g => g.y === y);
        long.ws.push(...runs(one, won).map(tag(m))); long.ls.push(...runs(one, lost).map(tag(m)));
      }
    }
    const T = (k, list) => { R[k] = Object.assign({kind: 'streak'}, rank(list, r => r.n, 1)); };
    T('streak_win', long.w); T('streak_loss', long.l); T('streak_win_season', long.ws); T('streak_loss_season', long.ls);

    const pairs = [];
    for (const a of L.ids) for (const b of L.ids) if (a < b) {
      const c = L.counted.filter(g => (g.a === a && g.b === b) || (g.a === b && g.b === a));
      if (!c.length) continue;
      const w = c.filter(g => g.win === a).length, l = c.filter(g => g.win === b).length, share = (w + (c.length - w - l) / 2) / c.length;
      pairs.push({a, b, games: c, n: c.length, po: c.filter(g => g.k !== 'R').length, w, l, t: c.length - w - l, share});
      for (const m of [a, b]) over.push(...runs(c, g => g.win === m).map(r => Object.assign({m, o: m === a ? b : a}, r)));
    }
    R.streak_pair = Object.assign({kind: 'streakpair'}, rank(over, r => r.n, 1));

    G('upset_regular', dec.filter(g => g.upset && g.k === 'R'), g => g.gap, 1);
    G('upset_playoff', dec.filter(g => g.upset && g.k !== 'R'), g => g.gap, 1);
    const weekly = [];
    for (const m of L.ids) for (const y of Object.keys(L.data.elo[m])) L.data.elo[m][y].forEach((v, i) => weekly.push({m, y: +y, w: i + 1, v}));
    weekly.sort((p, q) => p.y - q.y || p.w - q.w);
    R.rating_peak = Object.assign({kind: 'week'}, rank(weekly, x => L.edge ? x.v : Math.floor(x.v + 0.5), 1)); R.rating_low = Object.assign({kind: 'week'}, rank(weekly, x => L.edge ? x.v : Math.floor(x.v + 0.5), -1));

    R.game_high = Object.assign({kind: 'side'}, rank(sides, x => x.s, 1)); R.game_low = Object.assign({kind: 'side'}, rank(sides, x => x.s, -1));
    G('game_blowout', dec.filter(g => g.margin), g => g.margin, 1); G('game_closest_win', dec.filter(g => g.margin), g => g.margin, -1);
    G('game_high_loss', dec, g => Math.min(g.sa, g.sb), 1); G('game_low_win', dec, g => Math.max(g.sa, g.sb), -1);
    G('game_high_total', L.counted, g => g.sa + g.sb, 1);

    const count = f => L.ids.map(m => { const rows = Object.values(L.line[m]).filter(f); return {m, n: rows.length, years: rows.map(r => r.y)}; }).filter(x => x.n);
    const C = (k, f) => { R[k] = Object.assign({kind: 'count'}, rank(count(f), x => x.n, 1)); };
    C('titles_most', r => r.res === 'Champion'); C('runnerup_most', r => r.res === 'Runner-up');
    C('playoff_trips_most', r => r.res !== 'Missed' && r.res !== 'In progress');

    const P = (k, list, f, dir) => { R[k] = Object.assign({kind: 'pair'}, rank(list, f, dir)); };
    P('pair_most_meetings', pairs, p => p.n, 1); P('pair_most_playoff', pairs.filter(p => p.po), p => p.po, 1);
    P('pair_lopsided', pairs.filter(p => p.n >= 8).map(p => p.share >= 0.5 ? p : {a: p.b, b: p.a, games: p.games, n: p.n, po: p.po, w: p.l, l: p.w, t: p.t, share: 1 - p.share}), p => p.share, 1);
    P('pair_even', pairs.filter(p => p.n >= 12), p => Math.abs(p.share - 0.5), -1);
    return R;
  }

  return {load, slugs, pair, records, runs, rank, score, other, rating};
});
