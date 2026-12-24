#!/usr/bin/env node
// Opens the page in a real browser and tries it: every pair, the record book, addresses, keyboard, widths, colours, weight.
//   node rivalries/check/browser.js [folder for pictures]       Needs Playwright with Chromium (not part of this repository).
'use strict';
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.resolve(__dirname, '..', '..'), shots = process.argv[2] && path.resolve(process.argv[2]);
const C = require('../core.js'), D = require('../data.js'), L = C.load(D);
const TYPE = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8'};
let bytes = 0;
const server = http.createServer((q, r) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split(/[?#]/)[0])));
  fs.readFile(f, (e, b) => { if (!e) bytes += b.length; r.writeHead(e ? 404 : 200, {'content-type': TYPE[path.extname(f)] || 'application/octet-stream'}); r.end(e ? '' : b); });
});
const ok = t => console.log('ok  ' + t);
server.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${server.address().port}/rivalries.html`, browser = await chromium.launch();
  try {
    const errors = [], outside = [];
    const open = async (width, colorScheme, hash = '', scale = 1) => {
      const c = await browser.newContext({viewport: {width, height: 812}, colorScheme, deviceScaleFactor: scale}), p = await c.newPage();
      p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
      p.on('request', r => /^(http:\/\/127\.0\.0\.1|data:)/.test(r.url()) || outside.push(r.url()));
      await p.goto(base + hash); return p;
    };
    const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    const slug = m => D.managers[m][0].toLowerCase().replace(/[^a-z0-9]/g, '');

    let p = await open(375, 'light', '#records'); const weight = bytes;
    assert(weight < 300000); ok(`${weight} bytes in all, under 300 KB`);
    assert.strictEqual(await p.locator('.rec').count(), Object.keys(C.records(L)).length); assert(await fits(p));
    await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); assert(await fits(p));
    assert(!/undefined|NaN|null|\[object/.test(await p.innerText('main'))); ok('record book: every record drawn, no sideways scroll at 375');

    let n = 0;
    for (const a of L.ids) for (const b of L.ids) if (a !== b) {
      await p.evaluate(h => { location.hash = h; }, `${slug(a)}-vs-${slug(b)}`);
      await p.waitForFunction(([x, y]) => document.getElementById('sa').value === x && document.getElementById('sb').value === y && !document.getElementById('pair').hidden, [String(a), String(b)]);
      const q = C.pair(L, a, b), got = await p.locator('.board .n').allInnerTexts(), text = await p.innerText('main');
      assert.deepStrictEqual(got, q.counted.length ? [String(q.total[0]), String(q.total[1])] : ['–', '–'], `${a}-${b}`);
      assert(!/undefined|NaN|null|\[object/.test(text), `${a}-${b}: broken text`); assert(await fits(p), `${a}-${b}: sideways scroll`); n++;
    }
    ok(`${n} ordered pairs drawn at 375 with the right score, no broken text, no sideways scroll`);

    p = await open(375, 'light', '#jerry-vs-kremer');
    await p.selectOption('#sb', {label: 'Max Gindi'}); await p.waitForFunction(() => location.hash === '#jerry-vs-gindi');
    await p.goBack(); await p.waitForFunction(() => document.querySelectorAll('.board .nm')[1].textContent === 'Matt Kremer'); ok('address follows the choice, and Back returns');
    await p.selectOption('#sa', {label: 'Matt Kremer'}); await p.waitForFunction(() => location.hash === '#kremer-vs-jerry'); ok('choosing the same manager twice swaps the two');
    await p.focus('#margins svg'); const before = await p.innerText('#margins .read'); await p.keyboard.press('Home'); const first = await p.innerText('#margins .read');
    assert(before !== first && first.startsWith('2011')); await p.keyboard.press('ArrowRight'); assert((await p.innerText('#margins .read')).startsWith('2012')); ok('chart walks with the keyboard');
    await p.selectOption('#yr', '2026'); assert((await p.innerText('#ratings .read')).startsWith('After 2026 week 14')); ok('ratings by week');
    p = await open(375, 'light', '#jerry-vs-kremer'); const seen = [];
    for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => document.activeElement.id || document.activeElement.textContent.slice(0, 20) || document.activeElement.tagName)); }
    for (const id of ['tab-book', 'sa', 'swap', 'sb', 'copy']) assert(seen.includes(id), `${id} not reached by Tab: ${seen}`); ok('Tab reaches every control');
    for (const bad of ['#foo', '#jerry-vs-jerry', '#%E0%A4%A', '#jerry-vs-constructor', '#<img src=x>']) { p = await open(375, 'light', bad); assert(await p.isVisible('#msg'), bad); assert.strictEqual(await p.locator('.board').count(), 1); } ok('a wrong address says so and still shows a pair');

    const pics = [['longest-name', '#mike-vs-freund'], ['never-met', '#chuck-vs-molly'], ['one-game', '#goldman-vs-chase'], ['tied-record', '#records'], ['jerry-kremer', '#jerry-vs-kremer']];
    for (const width of [375, 1280]) for (const scheme of ['light', 'dark']) for (const [name, hash] of pics) {
      p = await open(width, scheme, hash, 2); assert(await fits(p), `${name} ${width}`);
      if (shots) { fs.mkdirSync(shots, {recursive: true}); if (name === 'tied-record') await p.locator('#rec-season_worst_record').scrollIntoViewIfNeeded(); await p.screenshot({path: path.join(shots, `${name}-${width}-${scheme}.png`)}); }
      await p.context().close();
    }
    ok('375 and 1280 wide, light and dark' + (shots ? ', pictures taken' : ''));
    assert.deepStrictEqual(errors, []); assert.deepStrictEqual(outside, []); ok('no error in the console, no request to another host');
    console.log('PASS');
  } catch (e) { console.error('FAIL ' + (e.stack || e)); process.exitCode = 1; } finally { await browser.close(); server.close(); }
});
