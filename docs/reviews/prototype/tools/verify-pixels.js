// Screenshots both pages and compares every pixel, clicks real controls, hovers the charts and tests a failed download.
// Usage: EXT_DIR=... node verify-pixels.js <phone|desktop> <charts index c | charts index c2 | charts luck-history c | charts luck-history c2 | history | taps>
const {chromium} = require('playwright'), path = require('path'), {PNG} = require('pngjs'), pixelmatch = require('pixelmatch'), fs = require('fs');
const server = require('./server'), ROOT = path.resolve(__dirname, '../../../..'), [size, set, only, part] = process.argv.slice(2);
process.env.SAME_PHOTOS = '1';               // the resized address gets the full photo here, so everything but the resizing is compared exactly
const VP = {phone: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}, desktop: {viewport: {width: 1366, height: 768}}}[size];
const P = 'https://site.test/', Q = process.env.CONTROL ? P : P + 'docs/reviews/prototype/'   ; // CONTROL=1: the original against itself
let n = 0, bad = [], ctx;
const check = (name, ok, more = '') => { n++; if (!ok) bad.push(name + ' ' + more); };
const open = async (u, vp) => { const p = await ctx.newPage(); if (vp) await p.setViewportSize(vp); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(u); return p; };
async function same(name, a, b, opt = {fullPage: true}) {
  const [x, y] = (await Promise.all([a.screenshot(opt), b.screenshot(opt)])).map(s => PNG.sync.read(s));
  if (x.width !== y.width || x.height !== y.height) return check(name, false, `size ${x.width}x${x.height} vs ${y.width}x${y.height}`);
  const d = Buffer.compare(x.data, y.data) ? pixelmatch(x.data, y.data, null, x.width, x.height, {threshold: 0, includeAA: true}) : 0;
  check(name, d === 0, d + ' pixels');
}
const idle = p => p.waitForFunction(() => { const l = document.getElementById('loading'); return (!l || l.hidden) && document.querySelector('#app footer'); });
const chartState = () => Object.values(Chart.instances).map(c => ({id: c.canvas.id, png: c.canvas.toDataURL(), data: JSON.stringify(c.data.datasets.map(d => [d.label, d.data])),
  labels: JSON.stringify(c.data.labels), tip: c.tooltip.opacity ? JSON.stringify([c.tooltip.title, c.tooltip.body, c.tooltip.x, c.tooltip.y]) : '',
  ticks: JSON.stringify(Object.values(c.scales).map(s => s.ticks.map(t => t.label)))}));
const settle = p => p.waitForTimeout(80);

async function charts() {
  for (const f of [only + '.html']) {
    const [a, b] = await Promise.all([open(P + f), open(Q + f)]);
    await a.waitForTimeout(1500);
    let tips = 0;
    const both = async name => {
      await Promise.all([settle(a), settle(b)]);
      const [x, y] = await Promise.all([a.evaluate(chartState), b.evaluate(chartState)]);
      if (x.some(c => c.tip)) tips++;
      for (const i of [0, 1]) for (const k of Object.keys(x[i])) check(`${f} ${name} ${x[i].id} ${k}`, x[i][k] === y[i][k]);
    };
    await both('open');
    for (const id of [part]) {          // touch or hover a grid of points: compares the whole drawing and the tooltip each time
      const box = await a.evaluate(id => { const c = document.getElementById(id); c.scrollIntoView(); const r = c.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, id);
      await b.evaluate(id => document.getElementById(id).scrollIntoView(), id);
      for (let i = 0; i < 16; i++) for (const fy of [0.35, 0.6, 0.85]) {
        const X = box[0] + box[2] * (0.12 + i * 0.057), Y = box[1] + box[3] * fy;
        await Promise.all([a, b].map(p => p.mouse.move(X, Y))); await a.waitForTimeout(420);
        await both(`hover ${id} ${i} ${fy}`);
      }
      const legend = await a.evaluate(id => Object.values(Chart.instances).find(c => c.canvas.id === id).legend.legendHitBoxes.map(h => [h.left + 5, h.top + 5]), id);
      for (const [lx, ly] of legend.slice(0, 5)) {   // hide a manager by tapping the legend
        await Promise.all([a, b].map(p => p.mouse.click(box[0] + lx, box[1] + ly))); await Promise.all([a, b].map(p => p.mouse.move(2, 2))); await a.waitForTimeout(1300); await both(`legend ${id}`);
      }
    }
    check(f + ' tooltips were really open', tips > 20, String(tips));
    if (f === 'luck-history.html') for (const k of ['name', 'name', 'luck', 'luck', 'luck_sd', 'z_luck', 'score_z', 'opp_z', 'opp_z']) {
      const t = await Promise.all([a, b].map(async p => { await p.click(`th[data-k="${k}"]`); return p.evaluate(() => document.getElementById('t').outerHTML); }));
      check('table by ' + k, t[0] === t[1]);
    }
    if (part === 'c') for (const steps of [[320], [320, 700, 1100], [844, 390], [1920, 1366, 500], [390, 844, 390]]) {
      // turn the phone, resize the window: the copy must end up exactly like the ORIGINAL opened fresh at that width
      const d = await open(Q + f); await d.waitForTimeout(1300);
      for (const w of steps) { await d.setViewportSize({width: w, height: 800}); await d.waitForTimeout(700); }
      await d.waitForTimeout(700);
      const c = await open(P + f, {width: steps.at(-1), height: 800}); await c.waitForTimeout(1500);
      const [x, y] = [await c.evaluate(chartState), await d.evaluate(chartState)];
      for (const i of [0, 1]) for (const k of Object.keys(x[i])) check(`${f} resize ${steps} ${x[i].id} ${k}`, x[i][k] === y[i][k]);
      // Chromium redraws a card's rounded corner up to one colour step (of 255) differently after a resize: allow 20 such pixels, nothing more
      const [m, o] = [await c.screenshot(), await d.screenshot()].map(s => PNG.sync.read(s)); let px = 0, step = 0;
      for (let i = 0; i < m.data.length; i++) { const e = Math.abs(m.data[i] - (o.data[i] ?? 999)); if (e) { px++; step = Math.max(step, e); } }
      check(`${f} resize ${steps} picture`, m.data.length === o.data.length && step <= 1 && px <= 60, `${px} values, step ${step}`); await c.close(); await d.close();
    }
    const text = await Promise.all([a, b].map(p => p.evaluate(() => document.body.innerText))); check(f + ' text', text[0] === text[1]);
    if (part === 'c2') for (const sel of ['.card >> nth=0', '.card >> nth=1', 'body']) {
      const tall = {width: VP.viewport.width, height: 2600}, [c, d] = await Promise.all([open(P + f, tall), open(Q + f, tall)]); await c.waitForTimeout(1500);
      if (sel === 'body') await same(f + ' full page', c, d, {});
      else { const s = await Promise.all([c, d].map(p => p.locator(sel).screenshot())); check(`${f} ${sel}`, s[0].equals(s[1])); }
      await c.close(); await d.close();
    }
    check(f + ' errors', !a.errs.length && !b.errs.length, b.errs.join());
    await a.close(); await b.close();
  }
}
async function history() {
  const [a, b] = await Promise.all([open(P + 'history.html'), open(Q + 'history.html')]);
  const list = await a.evaluate(() => ['', ...Object.keys(VIEWS).map(v => '#v=' + v), '#v=manager&m=8', '#v=manager&m=19', '#v=h2h&a=8&b=9', '#v=cloud&pos=RB&mode=rel&lay=year', '#v=loyalty&meas=weeks&pos=QB',
    ...[2011, 2015, 2018, 2022, 2026].flatMap(y => TABS.map(t => `#y=${y}&tab=${t[0]}`)), '#y=2012&tab=rosters&w=5&pos=1', '#y=2023&tab=draft&m=8', '#y=2020&tab=moves&m=5']);
  for (const h of list) {
    await Promise.all([a, b].map(async p => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(40); await idle(p); await p.evaluate(() => document.fonts.ready); }));
    // photos on screen must have arrived in both
    await Promise.all([a, b].map(p => p.waitForFunction(() => [...document.querySelectorAll('#app img')].every(i => { const r = i.getBoundingClientRect(); return i.complete || r.top > innerHeight || r.left > innerWidth; }))));
    await a.waitForTimeout(150);
    await same('history.html' + h, a, b);
  }
  const fonts = await Promise.all([a, b].map(p => p.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + f.weight + f.style + f.unicodeRange).sort().join())));
  check('same fonts loaded', fonts[0] === fonts[1] && fonts[0]);
  check('history errors', !a.errs.length && !b.errs.length, b.errs.join());
}
async function taps() {                      // real clicks and picks on the live pages, then trouble
  const [a, b] = await Promise.all([open(P + 'history.html'), open(Q + 'history.html')]), html = p => p.evaluate(() => [location.hash, scrollY, document.getElementById('app').innerHTML.replace(/combiner\/i\?img=\/(i\/headshots\/nfl\/players\/full\/\d+\.png)&amp;w=(200|360)/g, '$1')].join('\n'));
  const both = async (name, f) => { await Promise.all([a, b].map(async p => { await f(p); await p.waitForTimeout(80); await idle(p); await p.waitForTimeout(40); })); const [x, y] = await Promise.all([html(a), html(b)]); check(name, x === y); };
  let seed = 7; const rnd = k => (seed = seed * 48271 % 2147483647) % k;
  for (let i = 0; i < 160; i++) {            // a random walk over every link, row and picker on the page
    const list = await a.evaluate(() => [...document.querySelectorAll('#app a[href^="#"], #app [onclick], #app select, #app input, #app summary')].length);
    const k = rnd(list), r = rnd(1000);
    await both(`walk ${i}`, p => p.evaluate(([k, r]) => {
      const e = document.querySelectorAll('#app a[href^="#"], #app [onclick], #app select, #app input, #app summary')[k];
      if (e.tagName === 'SELECT') { e.selectedIndex = r % e.options.length; e.dispatchEvent(new Event('change')); } else if (e.dispatchEvent) e.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
    }, [k, r]));
    if (i % 9 === 8) await both(`back ${i}`, p => p.goBack());
    if (i % 40 === 39) { const w = i % 80 === 39 ? 600 : 1200; await both('resize ' + w, p => p.setViewportSize({width: w, height: 800})); }
  }
  check('walk errors', !a.errs.length && !b.errs.length, b.errs.join());
  // two quick taps: the last one wins
  const c = await open(Q + 'history.html');
  await c.evaluate(() => { location.hash = '#v=cloud'; setTimeout(() => location.hash = '#y=2013&tab=trades'); }); await c.waitForTimeout(500);
  check('last tap wins', await c.evaluate(() => /2013/.test(document.querySelector('h1').textContent)));
  // download fails: says so, keeps the page, and Try again works
  await ctx.route('**/r2014.js*', r => r.abort());
  await c.evaluate(() => location.hash = '#y=2014&tab=rosters'); await c.waitForTimeout(300);
  check('failure is shown', /Couldn/.test(await c.evaluate(() => { const l = document.getElementById('loading'); return l.hidden ? '' : l.textContent; })));
  await ctx.unroute('**/r2014.js*'); await c.click('#loading button'); await idle(c);
  check('try again', await c.evaluate(() => document.querySelectorAll('.team').length > 5));
  // photos dropped for a download that then fails come back
  const e = await ctx.newPage(); await ctx.route('**/a.espncdn.com/**', r => setTimeout(() => r.continue().catch(() => 0), 1500)); await ctx.route('**/league.js*', r => setTimeout(() => r.abort(), 300));
  await e.goto(Q + 'history.html', {waitUntil: 'commit'}); await e.waitForSelector('#app footer', {state: 'attached'});
  const srcs = () => e.evaluate(() => [...document.querySelectorAll('#app img')].map(i => i.getAttribute('src')).join());
  const s0 = await srcs(); await e.evaluate(() => location.hash = '#v=records'); await e.waitForTimeout(100); const s1 = await srcs(); await e.waitForTimeout(700);
  check('photos held, then back', s0 !== s1 && s0 === await srcs() && await e.evaluate(() => !document.querySelector('[data-held]') && /Couldn/.test(document.getElementById('loading').textContent)));
  await ctx.unroute('**/a.espncdn.com/**'); await ctx.unroute('**/league.js*');
  // the site is rebuilt while the page is open: one reload, then the message, never a loop
  let loads = 0; c.on('load', () => loads++);
  await ctx.route('**/r2016.js*', r => r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'docs/reviews/prototype/history-data/r2016.js'), 'utf8').replace(/^__part\('r2016','\w+'/, "__part('r2016','newer'")}));
  await c.evaluate(() => location.hash = '#y=2016&tab=rosters'); await c.waitForTimeout(1500);
  check('stale part reloads once', loads === 1 && /Couldn/.test(await c.textContent('#loading')), String(loads));
}
(async () => {
  const srv = await server.start(ROOT), br = await chromium.launch(server.launch(srv.port));
  ctx = await br.newContext({...VP, ignoreHTTPSErrors: true});
  await {charts, history, taps}[set]();
  console.log(`${size} ${set} ${only || ''} ${part || ''}: ${n} checks, ${bad.length} failed`, bad.slice(0, 12)); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(size, set, e); process.exit(2); });
