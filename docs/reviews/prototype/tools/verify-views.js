// Draws every view state in both pages and compares the HTML, character by character.
// Usage: EXT_DIR=... node verify-views.js <phone|desktop> <rosters|seasons|league|cloud|loyalty|cold> [k/n]
const {chromium} = require('playwright'), path = require('path'), server = require('./server');
const ROOT = path.resolve(__dirname, '../../../..'), [size, set, shard = '0/1'] = process.argv.slice(2), [sk, sn] = shard.split('/').map(Number);
const VP = {phone: {viewport: {width: 390, height: 844}, isMobile: true, deviceScaleFactor: 1}, desktop: {viewport: {width: 1366, height: 768}}}[size];
const URLS = ['https://site.test/history.html', 'https://site.test/docs/reviews/prototype/history.html'];

function states(set) {                       // runs in the ORIGINAL page, so the list comes from its data
  const out = [], q = o => out.push('#' + new URLSearchParams(Object.entries(o).filter(e => e[1] != null)).toString());
  const M = Object.keys(D.mg).map(Number), none = [null], CM = D.lg.current;
  if (set === 'rosters') for (const s of D.seasons) for (const w of [null, ...Object.keys(s.rost), 99]) for (const m of [null, ...Object.keys(s.rost[w] || s.rost[1])]) for (const pos of [null, 1]) q({y: s.y, tab: 'rosters', w, m, pos});
  if (set === 'seasons' || set === 'cold') for (const s of D.seasons) {
    for (const [t] of TABS.concat([['nonsense']])) q({y: s.y, tab: t});
    q({y: s.y});
    if (set === 'seasons') for (const m of M) { q({y: s.y, tab: 'draft', m}); q({y: s.y, tab: 'moves', m}); }
    if (set === 'seasons' && s.depth) for (const w of Object.keys(s.depth.weeks)) q({y: s.y, tab: 'depth', w});
  }
  if (set === 'league' || set === 'cold') { out.push('', '#y=1999', '#v=nope', '#v=constructor'); for (const v of Object.keys(VIEWS)) q({v}); }
  if (set === 'league') {
    for (const m of [...M, 77]) for (const v of ['manager', 'elo', 'live', 'luck', 'facts', 'managers']) q({v, m});
    for (const s of D.seasons) for (const m of [null, ...CM]) q({v: 'luck', y: s.y, m});
    for (const a of M) for (const b of M) q({v: 'h2h', a, b});
  }
  if (set === 'cloud') for (const [pos] of CPOS) for (const mode of ['now', 'rel']) for (const lay of ['all', 'year']) for (const m of [null, ...M]) q({v: 'cloud', pos, mode, lay, m});
  if (set === 'loyalty') {
    const L = D.lg.loyalty, ys = [...new Set(L.agg.map(r => r[1]))].sort(), pp = [null, ...L.pos], mm = [null, 'starts', 'weeks'], ts = [...new Set(L.agg.map(r => r[2]))];
    for (const y0 of ys) for (const y1 of ys) for (const pos of pp) for (const meas of mm) q({v: 'loyalty', y0, y1, pos, meas});
    for (const m of M) for (const meas of mm) { for (const pos of pp) q({v: 'loyalty', m, pos, meas}); for (const t of ts) q({v: 'loyalty', m, meas, t}); }
  }
  return out;
}
async function shots(list) {                 // draw each state, return a hash and length of its HTML plus its visible text
  const box = document.getElementById('loading'), app = document.getElementById('app'), out = [];
  for (const h of list) {
    let err = '';
    history.replaceState(null, '', location.pathname + h);
    try { render(); } catch (e) { err = e.message; }
    while (box && !box.hidden) { if (/Couldn/.test(box.textContent)) { err = box.textContent; break; } await new Promise(r => setTimeout(r, 5)); }
    const x = new TextEncoder().encode(err ? 'ERR ' + err : app.innerHTML.replace(/combiner\/i\?img=\/(i\/headshots\/nfl\/players\/full\/\d+\.png)&amp;w=(200|360)/g, '$1'));
    out.push([Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', x))).map(b => b.toString(16).padStart(2, '0')).join(''), x.length, err]);
  }
  return out;
}
(async () => {
  const srv = await server.start(ROOT), br = await chromium.launch(server.launch(srv.port));
  const ctx = await br.newContext({...VP, ignoreHTTPSErrors: true}), errs = [];
  const open = async u => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(u + ' ' + e.message)); await p.goto(u); return p; };
  const a = await open(URLS[0]);
  const all = (await a.evaluate(states, set)).filter((_, i) => i % sn === sk), uniq = new Set(), diff = [];
  let bytes = 0, nerr = 0;
  const b = set === 'cold' ? null : await open(URLS[1]);
  for (let i = 0; i < all.length; i += 100) {
    const part = all.slice(i, i + 100), ra = await a.evaluate(shots, part); let rb = [];
    if (b) rb = await b.evaluate(shots, part);
    else for (const h of part) {             // each state in a newly opened page: catches a view that asks for too little data
      const p = await open(URLS[1] + h);
      await p.waitForFunction(() => document.getElementById('loading').hidden && document.getElementById('app').innerHTML);
      rb.push(await p.evaluate(async () => { const x = new TextEncoder().encode(document.getElementById('app').innerHTML.replace(/combiner\/i\?img=\/(i\/headshots\/nfl\/players\/full\/\d+\.png)&amp;w=(200|360)/g, '$1'));
        return [Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', x))).map(b => b.toString(16).padStart(2, '0')).join(''), x.length, '']; }));
      await p.close();
    }
    part.forEach((h, j) => { uniq.add(ra[j][0]); bytes += ra[j][1]; if (ra[j][2]) nerr++; if (ra[j][0] !== rb[j][0]) diff.push([h, ra[j], rb[j]]); });
  }
  console.log(`${size} ${set} ${shard}: ${all.length} states, ${uniq.size} distinct pages, ${(bytes / 1e6).toFixed(0)} MB of HTML, ${diff.length} differ, ${nerr} throw in both`, diff.slice(0, 5), [...new Set(errs)].slice(0, 5));
  process.exit(diff.length ? 1 : 0);
})();
