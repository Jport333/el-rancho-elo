// Stands in for the real hosts: GitHub Pages (gzip), jsDelivr, Google Fonts and ESPN's image host, all over HTTP/2.
// Usage: const {start} = require('./server'); const srv = await start(rootDir); srv.port; srv.log; srv.close()
const http2 = require('http2'), fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os');
const {execFileSync} = require('child_process');
const EXT = process.env.EXT_DIR;               // saved copies: chart.umd.js, fonts.css, fonts/*.woff2 (see README)
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2'};
exports.start = async root => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cert-')), k = dir + '/k.pem', c = dir + '/c.pem';
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', k, '-out', c, '-days', '2', '-subj', '/CN=local'], {stdio: 'ignore'});
  const cache = {}, log = [];
  const srv = http2.createSecureServer({key: fs.readFileSync(k), cert: fs.readFileSync(c), allowHTTP1: true}, (req, res) => {
    const host = (req.headers[':authority'] || req.headers.host || '').split(':')[0], u = new URL(req.url, 'https://x');
    let file, enc = 'gzip';
    if (host === 'site.test') file = path.join(root, path.normalize(decodeURIComponent(u.pathname)));
    else if (host === 'cdn.jsdelivr.net') { file = EXT + '/chart.umd.js'; enc = 'br'; }
    else if (host === 'fonts.googleapis.com') file = EXT + '/fonts.css';
    else if (host === 'fonts.gstatic.com') { file = EXT + '/fonts/' + path.basename(u.pathname); enc = ''; }
    else if (host === 'a.espncdn.com') {     // real photos if saved in EXT_DIR/img (full size) and EXT_DIR/img200 and img360 (resized), else one pixel
      const q = u.searchParams.get('img'), f = `${EXT}/${q && !process.env.SAME_PHOTOS ? 'img' + u.searchParams.get('w') : 'img'}/${path.basename(q || u.pathname)}`, px = fs.existsSync(f) ? fs.readFileSync(f) : PX;
      log.push({host, path: req.url, bytes: px.length, raw: px.length, standin: px === PX});
      res.writeHead(200, {'content-type': 'image/png', 'content-length': px.length, 'cache-control': 'max-age=600'}); return res.end(px);
    }
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { log.push({host, path: u.pathname, missing: true}); res.writeHead(404); return res.end(); }
    const hit = cache[file] ||= (() => { const raw = fs.readFileSync(file);
      return {raw, out: enc === 'gzip' ? zlib.gzipSync(raw, {level: 6}) : enc === 'br' ? zlib.brotliCompressSync(raw) : raw}; })();
    log.push({host, path: u.pathname, bytes: hit.out.length, raw: hit.raw.length});
    const head = {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': hit.out.length,
      'cache-control': 'max-age=600', 'access-control-allow-origin': '*'};
    if (enc) head['content-encoding'] = enc;
    res.writeHead(200, head); res.end(hit.out);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return {port: srv.address().port, log, close: () => srv.close()};
};
// Launch options: every host resolves to this server, so the browser never leaves the machine (hence no proxy).
exports.launch = port => ({
  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k))),
  args: ['--ignore-certificate-errors', '--enable-precise-memory-info', '--no-proxy-server', `--host-resolver-rules=MAP * 127.0.0.1:${port}`]});
