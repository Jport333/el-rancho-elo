#!/usr/bin/env python3
"""Make the lighter pages from the three generated pages. Reads the originals, never writes them.
   Usage: python3 build.py [--full-photos] [output folder]   (after `npm install` in this folder)
   Thumbnails use 200-pixel copies from ESPN's own resizer (360 for the bigger draft ones); --full-photos keeps the original files."""
import hashlib, json, pathlib, re, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[3]
SMALL = '--full-photos' not in sys.argv
OUT = pathlib.Path(([a for a in sys.argv[1:] if a[0] != '-'] or [HERE.parent])[0]).resolve()
CHART = 'chart-line-4.4.1.min.js'
CDN = '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>\n'
LITE = ['y', 'n', 'fmt', 'champ', 'champTeam', 'ru', 'final', 'email', 'teams', 'games', 'champMini']  # all the front page and League pages read
OWN = ['cloud', 'loyalty', 'tds']           # each drawn by one view only


def swap(text, old, new):
    assert text.count(old) == 1, f'{text.count(old)} matches for {old[:60]!r}'
    return text.replace(old, new)


def dumps(o):
    j = json.dumps(o, separators=(',', ':'), ensure_ascii=False)
    if SMALL:
        j = re.sub(r'(<span class=\\"face[^>]*><img [^>]*src=\\"https://a\.espncdn\.com/)(i/headshots/nfl/players/full/\d+\.png)',
                   lambda m: f"{m[1]}combiner/i?img=/{m[2]}&amp;w={360 if 'face lg' in m[1] else 200}", j)
    return j


def chart_pages():
    subprocess.run([str(HERE / 'node_modules/.bin/esbuild'), 'chart-entry.js', '--bundle', '--minify', '--format=iife',
                    '--legal-comments=inline', f'--outfile={OUT / CHART}', '--log-level=warning'], cwd=HERE, check=True)
    lib = f'<script src="{CHART}"></script>\n'
    for name in ('index.html', 'luck-history.html'):
        h = (ROOT / name).read_bytes().decode()
        h = swap(h, CDN, '')
        boxes = re.findall(r'<canvas id="(c2?)" height="(\d+)"></canvas>', h)
        assert len(boxes) == 2
        # each chart fills a box of fixed height. Before, the card took its height from the chart and the chart was capped
        # by the card, so a chart that shrank once (narrow window, turned phone) could never grow back.
        # The box also holds the chart's place until it is drawn.
        for i, px in boxes:
            c = f'<canvas id="{i}" height="{px}"></canvas>'
            h = swap(h, c, f'<div class="plot" style="height:{px}px">{c}</div>')
        h = h.replace('</style>', '  .plot { position:relative; }\n  .plot canvas { display:block; height:100%; }\n</style>', 1)
        h = swap(h, 'responsive: true, interaction', 'responsive: true, maintainAspectRatio: false, interaction')
        if name == 'index.html':
            h = swap(h, '<script>\nconst SEASONS', lib + '<script>\nconst SEASONS')
        else:                               # the table needs no chart library: draw it first
            a, b = h.index('const TABLE = '), h.index('\n', h.index('const TABLE = ')) + 1
            table = h[a:b]
            h = h[:a] + h[b:]
            c = h.index('const COLS = ')
            d = h.index('</script>', c)
            code = h[c:d]
            h = h[:c].rstrip() + '\n' + h[d:]
            h = swap(h, '<script>\nconst SEASONS', '<script>\n' + table + code + '</script>\n' + lib + '<script>\nconst SEASONS')
        (OUT / name).write_bytes(h.encode())


def history():
    # the original has Windows line ends; a browser reads both the same
    h = (ROOT / 'history.html').read_bytes().decode().replace('\r\n', '\n')
    tag = '<script id="data" type="application/json">'
    s = h.index(tag) + len(tag)
    e = h.index('</script>', s)
    D = json.loads(h[s:e])
    parts = {'league': {k: v for k, v in D['lg'].items() if k not in OWN}}
    parts.update({k: {k: D['lg'][k]} for k in OWN if k in D['lg']})
    core = {**D, 'lg': {'live': {'season': D['lg']['live']['season']}} if D['lg'].get('live') else {}, 'seasons': []}
    for x in D['seasons']:
        core['seasons'].append({k: x[k] for k in LITE if k in x})
        parts[f"r{x['y']}"] = {'rost': x['rost']}
        parts[f"s{x['y']}"] = {k: v for k, v in x.items() if k not in LITE and k != 'rost'}
    folder = OUT / 'history-data'
    folder.mkdir(exist_ok=True)
    for f in folder.glob('*.js'):
        if f.stem not in parts:
            f.unlink()
    ver = {}
    for k, v in parts.items():
        j = dumps(v)
        ver[k] = hashlib.sha256(j.encode()).hexdigest()[:10]
        q = j.replace('\\', '\\\\').replace("'", "\\'")
        (folder / f'{k}.js').write_bytes(f"__part('{k}','{ver[k]}','{q}')\n".encode())
    page = h[:s] + dumps(core).replace('</', '<\\/') + h[e:]
    if SMALL:                               # the one thumbnail the view code writes itself (Team loyalty)
        page = swap(page, '<img class="tface" src="https://a.espncdn.com/i/headshots/nfl/players/full/${q.pid}.png"',
                    '<img class="tface" src="https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${q.pid}.png&amp;w=200"')
    font = re.search(r"@import url\('(https://fonts\.googleapis\.com/[^']+)'\);\n", page)
    page = swap(page, font.group(0), '')     # @import held the first paint until two other sites had answered
    page = swap(page, '<style>', '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
                f'<link rel="stylesheet" href="{font.group(1).replace("&", "&amp;")}" media="print" onload="this.media=\'all\'"><style>')
    page = swap(page, '</style></head><body><div id="app"></div>',
                '#loading{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--navy);color:var(--hi);padding:8px 16px;z-index:9}\n'
                '</style></head><body><div id="app"></div><div id="loading" role="status" hidden></div>')
    build = hashlib.sha256(dumps([core, ver]).encode()).hexdigest()[:10]
    loader = f'const D_VER = {dumps(build)}, PARTS = {dumps(ver)};\n' + (HERE / 'loader.js').read_bytes().decode()
    page = swap(page, 'function render(keep) {', loader + 'function draw(keep) {')
    (OUT / 'history.html').write_bytes(page.encode())


chart_pages()
history()
