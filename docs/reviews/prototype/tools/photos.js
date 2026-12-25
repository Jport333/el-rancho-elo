// The front page of history.html with real photos, on the same slow connection. Usage: EXT_DIR=... node photos.js <root> <runs> <phone|desktop> [taps]
const {chromium} = require('playwright'), fs = require('fs'), server = require('./server');
const [root, runs, size, only] = process.argv.slice(2), med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const NET = {offline: false, latency: 562.5, downloadThroughput: 1.6e6 * 0.9 / 8, uploadThroughput: 750e3 * 0.9 / 8};
const V = {phone: {viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true}, desktop: {viewport: {width: 1366, height: 768}}}[size];
async function one(port, file, tap) {
  const br = await chromium.launch(server.launch(port)), ctx = await br.newContext({...V, ignoreHTTPSErrors: true}), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  const url = {}, r = {img: 0, n: 0, other: 0}; let t0 = 0;
  await cdp.send('Network.enable'); cdp.on('Network.requestWillBeSent', e => { url[e.requestId] = e.request.url; t0 ||= e.timestamp; });
  cdp.on('Network.loadingFinished', e => { if (/espncdn/.test(url[e.requestId])) { r.img += e.encodedDataLength; r.n++; r.done = (e.timestamp - t0) * 1000; } else r.other += e.encodedDataLength; });
  await cdp.send('Network.emulateNetworkConditions', NET); await cdp.send('Emulation.setCPUThrottlingRate', {rate: size === 'phone' ? 4 : 1});
  await page.goto('https://site.test/' + file, {waitUntil: 'commit'});
  await page.waitForFunction(() => document.querySelector('#app footer'), null, {timeout: 60000});
  r.ready = await page.evaluate(() => new Promise(f => requestAnimationFrame(() => f(performance.now()))));
  if (tap) {
    await page.waitForTimeout(1500);
    r.tap = await page.evaluate(() => new Promise(done => { const t = performance.now(); new MutationObserver((_, o) => { o.disconnect(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - t))); })
      .observe(document.getElementById('app'), {childList: true}); location.hash = '#v=managers'; }));
  } else {
    await page.waitForLoadState('networkidle', {timeout: 110000}); await page.waitForTimeout(500);
    const b = await br.newBrowserCDPSession(), {processInfo} = await b.send('SystemInfo.getProcessInfo');
    r.mem = Math.max(...processInfo.filter(p => p.type === 'renderer').map(p => +fs.readFileSync(`/proc/${p.id}/smaps_rollup`, 'utf8').match(/^Pss_Anon:\s+(\d+)/m)[1] * 1024));
  }
  await br.close(); return r;
}
(async () => {
  const s = await server.start(root);
  for (const [name, f] of [['before', 'before.html'], ['after', 'after/history.html'], ['after, small photos', 'small/history.html']]) {
    const a = [], b = []; for (let i = 0; i < +runs; i++) { if (!only) a.push(await one(s.port, f)); b.push(await one(s.port, f, true)); }
    const m = k => med((only ? b : a).map(x => x[k] ?? 0));
    console.log(JSON.stringify({size, name, photos: m('n'), photoKB: Math.round(m('img') / 1024), otherKB: Math.round(m('other') / 1024), ready: Math.round(m('ready')), photosDone: Math.round(m('done')),
      memMB: Math.round(m('mem') / 1048576), tapDuringPhotos: Math.round(med(b.map(x => x.tap)))}));
  }
  console.log('stand-ins served: ' + s.log.filter(l => l.standin).length); process.exit();
})();
