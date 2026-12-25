// Loads each page cold on a slow connection and prints medians. Usage: EXT_DIR=... node measure.js <runs> <phone|desktop> <first job> <last job> > out.json   (jobs 0-15)
const {chromium} = require('playwright'), fs = require('fs'), path = require('path');
const server = require('./server');
const ROOT = path.resolve(__dirname, '../../../..'), RUNS = +process.argv[2] || 5, [ONLY, J0 = 0, J1 = 15] = process.argv.slice(3);
// DevTools "Slow 4G": 1.6 Mbit/s at 90%, 150 ms round trip x 3.75
const NET = {offline: false, latency: 562.5, downloadThroughput: 1.6e6 * 0.9 / 8, uploadThroughput: 750e3 * 0.9 / 8};
const SIZES = {phone: {viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 4},
               desktop: {viewport: {width: 1366, height: 768}, deviceScaleFactor: 1, cpu: 1}};
const P = 'docs/reviews/prototype/';
const hist = [['front page', ''], ['Managers', '#v=managers'], ['season 2015', '#y=2015'], ['2015 rosters', '#y=2015&tab=rosters&w=1'], ['Scoring cloud', '#v=cloud'], ['TD distance', '#v=tds']];
const JOBS = ['index.html', 'luck-history.html', 'history.html'].flatMap(f => [['before', f], ['after', P + f]].map(([side, url]) => ({f, side, url, hash: '', name: f})))
  .concat(hist.slice(1).flatMap(([n, h]) => [['before', 'history.html'], ['after', P + 'history.html']].map(([side, url]) => ({f: 'history.html', side, url, hash: h, name: 'history.html, opened at ' + n}))));
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

async function one(port, size, job) {
  const {cpu, ...ctxOpt} = SIZES[size];
  const br = await chromium.launch(server.launch(port));
  const ctx = await br.newContext({...ctxOpt, ignoreHTTPSErrors: true});
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('requestfailed', r => errs.push('failed ' + r.url()));
  let bytes = 0, reqs = 0, img = 0; const urls = {}, files = {};
  await cdp.send('Network.enable'); await cdp.send('Performance.enable');
  cdp.on('Network.requestWillBeSent', e => urls[e.requestId] = e.request.url);
  cdp.on('Network.loadingFinished', e => { if (/espncdn/.test(urls[e.requestId])) img++; else { bytes += e.encodedDataLength; reqs++; (files[new URL(urls[e.requestId]).pathname.split('/').pop()] = e.encodedDataLength); } });
  await cdp.send('Network.emulateNetworkConditions', NET);
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: cpu});
  await page.addInitScript(() => {
    window.__m = {long: [], cls: 0};
    new PerformanceObserver(l => l.getEntries().forEach(e => __m.long.push([e.startTime, e.duration]))).observe({type: 'longtask', buffered: true});
    new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) __m.cls += e.value; })).observe({type: 'layout-shift', buffered: true});
    new PerformanceObserver(l => l.getEntries().forEach(e => __m.lcp = e.startTime)).observe({type: 'largest-contentful-paint', buffered: true});
    // ready = the frame after the last piece of the view exists
    const ok = () => document.getElementById('app') ? document.querySelector('#app footer') && (document.getElementById('loading') || {hidden: true}).hidden
      : window.Chart && Object.keys(Chart.instances || {}).length === 2 && (!document.getElementById('t') || document.querySelector('#t td'));
    const tick = () => { if (ok()) requestAnimationFrame(() => __m.ready = performance.now()); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.goto(`https://site.test/${job.url}${job.hash}`, {waitUntil: 'commit', timeout: 120000});
  await page.waitForFunction(() => window.__m && __m.ready, null, {timeout: 120000});
  await page.waitForLoadState('networkidle', {timeout: 120000});
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => ({...__m, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime}));
  const out = {files: {...files}, bytes, reqs, img, fcp: m.fcp, lcp: m.lcp, ready: m.ready, cls: m.cls,
    respond: Math.max(m.ready, ...m.long.filter(l => l[0] < m.ready + 1000).map(l => l[0] + l[1])),   // view drawn and main thread free
    block: m.long.reduce((a, l) => a + Math.max(0, l[1] - 50), 0)};
  await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(300); await cdp.send('HeapProfiler.collectGarbage');
  out.heap = (await cdp.send('Performance.getMetrics')).metrics.find(x => x.name === 'JSHeapUsedSize').value;
  const b = await br.newBrowserCDPSession(), {processInfo} = await b.send('SystemInfo.getProcessInfo');
  out.rss = Math.max(...processInfo.filter(p => p.type === 'renderer').map(p => {
    try { return +fs.readFileSync(`/proc/${p.id}/smaps_rollup`, 'utf8').match(/^Pss_Anon:\s+(\d+)/m)[1] * 1024; } catch (e) { return 0; } }));
  if (job.name === 'history.html') {         // tap through the views from the open front page
    out.taps = {};
    for (const [n, h] of hist.slice(1).concat([['Managers again', '#v=managers']])) {
      const b0 = bytes;
      const t = await page.evaluate(h => new Promise(done => {
        const t0 = performance.now(), app = document.getElementById('app');
        const mo = new MutationObserver(() => { mo.disconnect(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - t0))); });
        mo.observe(app, {childList: true}); location.hash = h;
      }), h);
      await page.waitForTimeout(400);
      out.taps[n] = {ms: t, bytes: bytes - b0};
    }
  }
  if (errs.length) out.errs = errs;
  await br.close();
  return out;
}
(async () => {
  const srv = await server.start(ROOT), res = [];
  for (const size of Object.keys(SIZES).filter(s => !ONLY || s === ONLY)) for (const job of JOBS.slice(+J0, +J1 + 1)) {
    const rs = []; for (let i = 0; i < RUNS; i++) rs.push(await one(srv.port, size, job));
    const r = {size, name: job.name, side: job.side, runs: RUNS, files: rs[0].files};
    for (const k of ['bytes', 'reqs', 'img', 'fcp', 'lcp', 'ready', 'respond', 'block', 'cls', 'heap', 'rss']) r[k] = med(rs.map(x => x[k] ?? NaN));
    r.fcpRange = [Math.min(...rs.map(x => x.fcp)), Math.max(...rs.map(x => x.fcp))];
    if (rs[0].taps) r.taps = Object.fromEntries(Object.keys(rs[0].taps).map(k => [k, {ms: med(rs.map(x => x.taps[k].ms)), bytes: med(rs.map(x => x.taps[k].bytes))}]));
    const e = rs.flatMap(x => x.errs || []); if (e.length) r.errs = [...new Set(e)];
    res.push(r);
    console.error(size, job.side.padEnd(6), job.name, `${(r.bytes / 1024).toFixed(0)}KB fcp ${r.fcp?.toFixed(0)} ready ${r.ready.toFixed(0)} respond ${r.respond.toFixed(0)} cls ${r.cls.toFixed(3)} heap ${(r.heap / 1048576).toFixed(1)} rss ${(r.rss / 1048576).toFixed(0)}`,
      r.taps ? JSON.stringify(Object.fromEntries(Object.entries(r.taps).map(([k, v]) => [k, `${v.ms.toFixed(0)}ms ${(v.bytes / 1024).toFixed(0)}KB`]))) : '', r.errs || '');
  }
  srv.close(); console.log(JSON.stringify({net: NET, date: new Date().toISOString(), res}, null, 1)); process.exit();
})();
